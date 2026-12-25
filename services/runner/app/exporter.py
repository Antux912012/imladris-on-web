# SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
# SPDX-License-Identifier: Apache-2.0

from __future__ import annotations

import asyncio
import hashlib
import html
import json
import os
import shutil
import signal
import zipfile
from pathlib import Path
from typing import Any

from fastapi import HTTPException
from .provenance import build_provenance_record
from .security import resolve_safe_subpath, sanitize_env

_FORMAT_EXT = {
    "html": ".html",
    "pdf": ".pdf",
    "docx": ".docx",
    "rtf": ".rtf",
    "odt": ".odt",
    "odp": ".odp",
    "latex": ".tex",
    "revealjs": ".html",
    "ipynb": ".ipynb",
    "mallorn": ".mallorn.json",
}


def _write_minimal_odp(src_text: str, out_path: Path) -> None:
    """Writes a valid OpenDocument Presentation (.odp) ZIP archive from Markdown slides."""
    slides = [s.strip() for s in src_text.split("\n---\n") if s.strip()] or [src_text.strip() or "Slide 1"]
    pages_xml = []
    for idx, slide in enumerate(slides, start=1):
        lines = [ln.strip() for ln in slide.splitlines() if ln.strip()]
        title = html.escape(lines[0].lstrip("#").strip()) if lines else f"Slide {idx}"
        body_ps = "".join(
            f'<text:p>{html.escape(ln)}</text:p>' for ln in lines[1:12]
        )
        pages_xml.append(
            f'<draw:page draw:name="page{idx}" draw:master-page-name="Default">'
            f'<draw:frame draw:layer="layout" svg:width="24cm" svg:height="3cm" svg:x="2cm" svg:y="1.5cm">'
            f'<draw:text-box><text:p>{title}</text:p></draw:text-box></draw:frame>'
            f'<draw:frame draw:layer="layout" svg:width="24cm" svg:height="14cm" svg:x="2cm" svg:y="5cm">'
            f'<draw:text-box>{body_ps}</draw:text-box></draw:frame>'
            f'</draw:page>'
        )

    content_xml = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<office:document-content '
        'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" '
        'xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" '
        'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" '
        'xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" '
        'office:version="1.2">'
        '<office:body><office:presentation>'
        + "".join(pages_xml)
        + '</office:presentation></office:body></office:document-content>'
    )
    manifest_xml = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0">'
        '<manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.presentation"/>'
        '<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>'
        '</manifest:manifest>'
    )
    with zipfile.ZipFile(out_path, "w") as zf:
        zf.writestr("mimetype", "application/vnd.oasis.opendocument.presentation", compress_type=zipfile.ZIP_STORED)
        zf.writestr("content.xml", content_xml, compress_type=zipfile.ZIP_DEFLATED)
        zf.writestr("META-INF/manifest.xml", manifest_xml, compress_type=zipfile.ZIP_DEFLATED)


def _apply_export_limits() -> None:
    try:
        import resource
        resource.setrlimit(resource.RLIMIT_CPU, (120, 120))
        resource.setrlimit(resource.RLIMIT_FSIZE, (256 * 1024 * 1024, 256 * 1024 * 1024))
    except Exception:
        pass


def _kill_process_group(proc: asyncio.subprocess.Process) -> None:
    try:
        os.killpg(proc.pid, signal.SIGKILL)
    except (ProcessLookupError, OSError):
        proc.kill()


async def export_document(
    workspace_dir: Path,
    source_rel_path: str,
    export_format: str,
    include_provenance: bool,
    env_vars: list[dict[str, Any]],
    allow_execute: bool = True,
) -> dict[str, Any]:
    src = resolve_safe_subpath(workspace_dir, source_rel_path)
    if not src.is_file():
        raise HTTPException(status_code=404, detail="Source document not found")

    if export_format not in _FORMAT_EXT:
        raise HTTPException(status_code=400, detail=f"Unsupported export format: {export_format}")

    out_dir = workspace_dir / ".imladris_exports"
    out_dir.mkdir(parents=True, exist_ok=True)
    stem = src.stem
    if "/" in source_rel_path.replace("\\", "/").strip("/"):
        rel_hash = hashlib.sha256(source_rel_path.encode("utf-8")).hexdigest()[:8]
        stem = f"{stem}-{rel_hash}"
    suffix = ".revealjs.html" if export_format == "revealjs" else _FORMAT_EXT[export_format]
    out_path = out_dir / f"{stem}{suffix}"

    provenance = build_provenance_record(src, source_rel_path, env_vars)
    if include_provenance:
        prov_path = out_dir / f"{stem}.provenance.json"
        prov_path.write_text(json.dumps(provenance, indent=2), encoding="utf-8")

    if export_format == "mallorn":
        bundle = {
            "format": "mallorn/v1",
            "sourceRelPath": source_rel_path,
            "content": src.read_text(encoding="utf-8"),
            "provenance": provenance,
            "environment": env_vars,
        }
        out_path.write_text(json.dumps(bundle, indent=2), encoding="utf-8")
        rel_out = out_path.relative_to(workspace_dir).as_posix()
        return {
            "outputRelPath": rel_out,
            "sizeBytes": out_path.stat().st_size,
            "provenance": provenance if include_provenance else None,
        }

    if export_format == "odp":
        pandoc_bin = shutil.which("pandoc")
        soffice_bin = shutil.which("soffice") or shutil.which("libreoffice")
        converted = False
        if pandoc_bin and soffice_bin:
            tmp_pptx = out_dir / f"{stem}.tmp.pptx"
            lo_profile_dir = workspace_dir / ".imladris_tmp" / "lo_profile"
            try:
                p1 = await asyncio.create_subprocess_exec(
                    pandoc_bin, str(src), "-t", "pptx", "-o", str(tmp_pptx),
                    stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
                    cwd=str(workspace_dir), env=sanitize_env(workspace_dir),
                    start_new_session=True,
                    preexec_fn=_apply_export_limits,
                )
                try:
                    await asyncio.wait_for(p1.communicate(), timeout=60)
                except asyncio.TimeoutError:
                    _kill_process_group(p1)
                    await p1.wait()
                    raise HTTPException(status_code=504, detail="Pandoc PPTX export timed out")
                if p1.returncode == 0 and tmp_pptx.is_file():
                    lo_profile_dir.mkdir(parents=True, exist_ok=True)
                    p2 = await asyncio.create_subprocess_exec(
                        soffice_bin,
                        f"-env:UserInstallation={lo_profile_dir.resolve().as_uri()}",
                        "--headless", "--convert-to", "odp", "--outdir", str(out_dir), str(tmp_pptx),
                        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
                        cwd=str(workspace_dir), env=sanitize_env(workspace_dir),
                        start_new_session=True,
                        preexec_fn=_apply_export_limits,
                    )
                    try:
                        await asyncio.wait_for(p2.communicate(), timeout=60)
                    except asyncio.TimeoutError:
                        _kill_process_group(p2)
                        await p2.wait()
                        raise HTTPException(status_code=504, detail="LibreOffice ODP export timed out")
                    gen_odp = out_dir / f"{stem}.tmp.odp"
                    if gen_odp.is_file():
                        gen_odp.replace(out_path)
                        converted = True
            finally:
                tmp_pptx.unlink(missing_ok=True)
        if not converted:
            _write_minimal_odp(src.read_text(encoding="utf-8"), out_path)
        rel_out = out_path.relative_to(workspace_dir).as_posix()
        return {
            "outputRelPath": rel_out,
            "sizeBytes": out_path.stat().st_size,
            "provenance": provenance if include_provenance else None,
        }

    src_ext = src.suffix.lower()
    quarto_bin = shutil.which("quarto")
    rscript_bin = shutil.which("Rscript")

    if quarto_bin and src_ext in (".qmd", ".ipynb") and export_format in ("html", "pdf", "docx", "revealjs"):
        quarto_args = [
            quarto_bin,
            "render",
            str(src),
            "--to",
            export_format,
            "--output-dir",
            str(out_dir),
            "--output",
            out_path.name,
        ]
        if not allow_execute:
            quarto_args.append("--no-execute")
        proc = await asyncio.create_subprocess_exec(
            *quarto_args,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            cwd=str(workspace_dir),
            env=sanitize_env(workspace_dir),
            start_new_session=True,
            preexec_fn=_apply_export_limits,
        )
        try:
            _, stderr_b = await asyncio.wait_for(proc.communicate(), timeout=120)
        except asyncio.TimeoutError:
            _kill_process_group(proc)
            await proc.wait()
            raise HTTPException(status_code=504, detail="Quarto render timed out")
        if proc.returncode != 0 or not out_path.is_file():
            raise HTTPException(
                status_code=500,
                detail=f"Quarto export failed: {stderr_b.decode('utf-8', errors='replace')[:1000]}",
            )
    elif allow_execute and rscript_bin and src_ext == ".rmd" and export_format in ("html", "pdf", "docx"):
        rmd_fmt = {"html": "html_document", "pdf": "pdf_document", "docx": "word_document"}[export_format]
        render_expr = (
            "args <- commandArgs(trailingOnly=TRUE); "
            "rmarkdown::render(args[1], output_format=args[2], output_dir=args[3], output_file=args[4], quiet=TRUE)"
        )
        proc = await asyncio.create_subprocess_exec(
            rscript_bin,
            "-e",
            render_expr,
            str(src),
            rmd_fmt,
            str(out_dir),
            out_path.name,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            cwd=str(workspace_dir),
            env=sanitize_env(workspace_dir),
            start_new_session=True,
            preexec_fn=_apply_export_limits,
        )
        try:
            _, stderr_b = await asyncio.wait_for(proc.communicate(), timeout=120)
        except asyncio.TimeoutError:
            _kill_process_group(proc)
            await proc.wait()
            raise HTTPException(status_code=504, detail="R Markdown render timed out")
        if proc.returncode != 0 or not out_path.is_file():
            raise HTTPException(
                status_code=500,
                detail=f"R Markdown export failed: {stderr_b.decode('utf-8', errors='replace')[:1000]}",
            )
    else:
        pandoc_bin = shutil.which("pandoc")
        if pandoc_bin:
            pandoc_fmt = "revealjs" if export_format == "revealjs" else export_format
            cmd = [pandoc_bin, str(src), "-t", pandoc_fmt, "-s", "-o", str(out_path)]
            proc = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                cwd=str(workspace_dir),
                env=sanitize_env(workspace_dir),
                start_new_session=True,
                preexec_fn=_apply_export_limits,
            )
            try:
                _, stderr_b = await asyncio.wait_for(proc.communicate(), timeout=60)
            except asyncio.TimeoutError:
                _kill_process_group(proc)
                await proc.wait()
                raise HTTPException(status_code=504, detail="Pandoc export timed out")
            if proc.returncode != 0:
                raise HTTPException(
                    status_code=500,
                    detail=f"Pandoc export failed: {stderr_b.decode('utf-8', errors='replace')[:1000]}",
                )
        elif export_format == "html":
            text = html.escape(src.read_text(encoding="utf-8"))
            out_path.write_text(
                f"<!doctype html><html><head><meta charset='utf-8'></head><body><pre>{text}</pre></body></html>",
                encoding="utf-8",
            )
        else:
            raise HTTPException(status_code=500, detail="Pandoc is not installed")

    rel_out = out_path.relative_to(workspace_dir).as_posix()
    return {
        "outputRelPath": rel_out,
        "sizeBytes": out_path.stat().st_size,
        "provenance": provenance if include_provenance else None,
    }
