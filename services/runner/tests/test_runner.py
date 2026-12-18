# SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
# SPDX-License-Identifier: Apache-2.0

from __future__ import annotations

from pathlib import Path
from fastapi.testclient import TestClient

from app.main import app


def test_runner_security_stateful_exec_timeout_and_export(
    tmp_path: Path, monkeypatch
) -> None:
    monkeypatch.setenv("WORKSPACES_ROOT", str(tmp_path))
    monkeypatch.setenv("RUNNER_SHARED_SECRET", "unit-test-secret")

    headers = {"X-Runner-Secret": "unit-test-secret"}
    with TestClient(app) as client:
        # Missing secret -> 403
        unauth = client.post(
            "/execute",
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "engine": "python",
                "code": "print(1)",
            },
        )
        assert unauth.status_code == 403

        # Stateful Python execution
        r1 = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "engine": "python",
                "code": "answer = 41",
            },
        )
        assert r1.status_code == 200
        assert r1.json()["ok"] is True

        r2 = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "engine": "python",
                "code": "print(answer + 1)",
            },
        )
        assert r2.status_code == 200
        assert r2.json()["stdout"].strip() == "42"

        # Environment inspection
        env_resp = client.get(
            "/environment",
            headers=headers,
            params={"sessionKey": "ws-1:shared"},
        )
        assert env_resp.status_code == 200
        names = [v["name"] for v in env_resp.json()["variables"]]
        assert "answer" in names

        # Restart clears state
        rst = client.post(
            "/restart",
            headers=headers,
            json={"sessionKey": "ws-1:shared"},
        )
        assert rst.status_code == 200

        r3 = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "engine": "python",
                "code": "print(answer)",
            },
        )
        assert r3.json()["ok"] is False
        assert "NameError" in r3.json()["stderr"]

        # Timeout enforcement
        r_timeout = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "engine": "python",
                "code": "while True: pass",
                "timeoutMs": 300,
            },
        )
        assert r_timeout.status_code == 200
        assert r_timeout.json()["ok"] is False
        assert "timed out" in r_timeout.json()["stderr"].lower()

        # Export & path traversal check
        ws_dir = tmp_path / "ws-1"
        ws_dir.mkdir(parents=True, exist_ok=True)
        (ws_dir / "doc.qmd").write_text("# Title\n\nHello **world**.\n", encoding="utf-8")

        exp_ok = client.post(
            "/export",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "sourcePath": "doc.qmd",
                "format": "html",
                "includeProvenance": True,
            },
        )
        assert exp_ok.status_code == 200
        assert exp_ok.json()["outputRelPath"] == ".imladris_exports/doc.html"
        assert (ws_dir / ".imladris_exports/doc.html").is_file()

        exp_bad = client.post(
            "/export",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "sourcePath": "../../etc/passwd",
                "format": "html",
            },
        )
        assert exp_bad.status_code == 400

        # Env allowlist strips host secrets (including arbitrary API keys)
        monkeypatch.setenv("GEMINI_API_KEY", "secret-should-not-leak")
        r_env = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:envtest",
                "engine": "python",
                "code": "import os; print(os.environ.get('GEMINI_API_KEY', 'STRIPPED'), os.environ.get('RUNNER_SHARED_SECRET', 'STRIPPED'))",
            },
        )
        assert r_env.status_code == 200
        assert r_env.json()["stdout"].strip() == "STRIPPED STRIPPED"

        # Large (>100KB) stdout does not crash 64KB readline limit
        r_big = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:envtest",
                "engine": "python",
                "code": "print('A' * 120000)",
            },
        )
        assert r_big.status_code == 200
        assert r_big.json()["ok"] is True
        assert len(r_big.json()["stdout"].strip()) == 120000

        # SQL engine execution (stateful in-memory SQLite per session)
        r_sql = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:sqltest",
                "engine": "sql",
                "code": (
                    "CREATE TABLE cohort (id INTEGER, arm TEXT, score REAL);"
                    "INSERT INTO cohort VALUES (1, 'treat', 9.5), (2, 'ctrl', 6.2);"
                    "SELECT arm, score FROM cohort ORDER BY score DESC;"
                ),
            },
        )
        assert r_sql.status_code == 200
        assert r_sql.json()["ok"] is True
        assert "treat" in r_sql.json()["stdout"]
        assert "9.5" in r_sql.json()["stdout"]

        # Inspect DataFrame endpoint (works with list-of-dicts and pandas/polars/numpy/AnnData)
        r_df_setup = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:dftest",
                "engine": "python",
                "code": (
                    "cohort_rows = [\n"
                    "  {'gene': 'TP53', 'log2fc': 2.4, 'padj': 0.001},\n"
                    "  {'gene': 'BRCA1', 'log2fc': -1.8, 'padj': 0.02},\n"
                    "  {'gene': 'EGFR', 'log2fc': 3.1, 'padj': 0.0001},\n"
                    "]\n"
                ),
            },
        )
        assert r_df_setup.status_code == 200
        assert r_df_setup.json()["ok"] is True

        r_inspect = client.post(
            "/inspect-dataframe",
            headers=headers,
            json={
                "sessionKey": "ws-1:dftest",
                "varName": "cohort_rows",
                "sortBy": "log2fc",
                "sortDir": "desc",
                "rowLimit": 2,
            },
        )
        assert r_inspect.status_code == 200
        page = r_inspect.json()
        assert page["format"] == "dataframe"
        assert page["columns"] == ["gene", "log2fc", "padj"]
        assert page["totalRows"] == 3
        assert len(page["rows"]) == 2
        assert page["rows"][0][0] == "EGFR"

        # ODP presentation export
        (ws_dir / "deck.md").write_text("# Slide 1\n\nIntro\n\n---\n\n# Slide 2\n\nResults\n", encoding="utf-8")
        exp_odp = client.post(
            "/export",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "sourcePath": "deck.md",
                "format": "odp",
                "includeProvenance": True,
            },
        )
        assert exp_odp.status_code == 200
        assert exp_odp.json()["outputRelPath"] == ".imladris_exports/deck.odp"
        assert (ws_dir / ".imladris_exports/deck.odp").is_file()

        # Fast-path DataFrame inspect (no sort/search) returns valid page shape
        r_fast = client.post(
            "/inspect-dataframe",
            headers=headers,
            json={
                "sessionKey": "ws-1:dftest",
                "varName": "cohort_rows",
                "rowLimit": 2,
            },
        )
        assert r_fast.status_code == 200
        fast_page = r_fast.json()
        assert fast_page["format"] == "dataframe"
        assert fast_page["totalRows"] == 3
        assert len(fast_page["rows"]) == 2

        # SQLite ATTACH must be denied by authorizer
        r_sql_attach = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "engine": "sql",
                "code": "ATTACH DATABASE ':memory:' AS stolen;",
            },
        )
        assert r_sql_attach.status_code == 200
        assert r_sql_attach.json()["ok"] is False
