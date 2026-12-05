#!/usr/bin/env python3
"""Local-only CLI regression checks. All curl calls are stubs."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts/orca-report.sh"

with tempfile.TemporaryDirectory() as temporary:
    directory = Path(temporary)
    for tool in ("awk", "sed", "head", "dirname", "date", "cat", "mktemp", "rm"):
        (directory / tool).symlink_to(shutil.which(tool))
    curl = directory / "curl"
    marker = directory / "curl-called"
    curl.write_text('#!/bin/sh\nprintf called > "$MARKER"\nwhile [ "$#" -gt 0 ]; do\n  if [ "$1" = --output ]; then shift; printf mock-response > "$1"; fi\n  shift\ndone\nprintf "%s" "${MOCK_HTTP:-201}"\nexit "${MOCK_EXIT:-0}"\n')
    curl.chmod(0o755)
    env = {k: v for k, v in os.environ.items() if k not in
           ("SB_URL", "SUPABASE_URL", "SB_ANON_KEY", "SUPABASE_ANON_KEY", "ROOM_CODE")}
    env.update(PATH=str(directory), MARKER=str(marker))

    def run(args, code=0, stdin="", extra=None):
        result = subprocess.run(["/bin/sh", str(SCRIPT), *args], input=stdin,
                                text=True, capture_output=True, env={**env, **(extra or {})}, cwd="/")
        assert result.returncode == code, (args, result.returncode, result.stderr)
        return result

    def body(result):
        return json.loads(result.stdout.split("\n", 1)[1])

    message = '한글 "quote" \\ slash\nline\t\r\b\f' + chr(1) + '\n\n'
    for jq_enabled in (False, True):
        jq = directory / "jq"
        if jq_enabled:
            if not shutil.which("jq"):
                print("SKIP jq: not installed")
                continue
            jq.symlink_to(shutil.which("jq"))
        result = run(["wf-pilot-carousel-1", "orca-codex", "studio", "dry-run test", "--dry-run"])
        payload = body(result)
        assert payload["message"] == "dry-run test"
        assert payload["room_code"] == "gannali-work"
        assert payload["agent_name"] == "Orca" and payload["stage"] == ""
        assert result.stdout.startswith("https://arrvlzpqekgyaqucbjac.supabase.co/rest/v1/office_workflow_logs\n")
        assert not marker.exists(), "dry-run invoked curl"
        assert body(run(["wf", "role", "studio", message, "--dry-run"]))["message"] == message
        assert body(run(["--dry-run", "wf"], stdin=message))["message"] == message
        result = run(["wf", "role", "workroom", message, "--stage", "invalid", "--dry-run"])
        assert body(result)["zone"] == "studio" and body(result)["stage"] == ""
        assert "mapped" in result.stderr and "Invalid stage" in result.stderr
        result = run(["--dry-run", "--stage", "production", "--agent", message,
                      "--artifact-url", 'https://example.test/a?x="yes"', "wf", "카피라이터", "meeting", message],
                     extra={"SB_URL": "https://short.test/", "SUPABASE_URL": "https://long.test",
                            "SB_ANON_KEY": "short-test-key", "SUPABASE_ANON_KEY": "long-test-key", "ROOM_CODE": message})
        assert result.stdout.startswith("https://short.test/rest/v1/office_workflow_logs\n")
        payload = body(result)
        assert payload["room_code"] == message and payload["agent_name"] == message
        assert payload["stage"] == "production" and payload["agent_role"] == "카피라이터"
        assert "test-key" not in result.stdout
        assert body(run(["--dry-run", "wf", "r", "command", "--", "--literal"]))["message"] == "--literal"
        print("PASS JSON, defaults, options, stdin, precedence, zero-network dry-run:", "jq" if jq_enabled else "awk")

    for args in ([], [""], ["wf"], ["wf", "r", "bad", "m"], ["--stage"],
                 ["--artifact-url"], ["--agent"], ["--stage", "--dry-run", "wf"],
                 ["--agent", "--dry-run", "wf"], ["--artifact-url", "--dry-run", "wf"], ["--wat"], ["wf", "r", "studio", ""],
                 ["wf", "r", "studio", "m", "extra"]):
        run(args, 2)
    assert "Usage:" in run(["--help"]).stdout
    run(["wf", "r", "studio", "m", "--dry-run"], 2, extra={"SB_URL": "invalid"})
    assert not marker.exists()
    result = run(["--dry-run", "wf", "r", "studio", "m"], extra={"SUPABASE_URL": "https://secondary.test/", "SUPABASE_ANON_KEY": "synthetic-key"})
    assert result.stdout.startswith("https://secondary.test/rest/v1/office_workflow_logs\n")
    assert "synthetic-key" not in result.stdout
    for status in ("400", "409", "500", "302"):
        result = run(["wf", "r", "studio", "m"], 1, extra={"MOCK_HTTP": status})
        assert "mock-response" in result.stderr and "HTTP " + status in result.stderr
        if status == "409":
            assert "존재하는 workflow_id를 쓰세요" in result.stderr
    result = run(["wf", "r", "studio", "m"], 1, extra={"MOCK_EXIT": "7"})
    assert "mock-response" in result.stderr and "Network request failed" in result.stderr
    result = run(["wf", "r", "studio", "m"])
    assert result.stdout.startswith("ok: orca-") and len(result.stdout.splitlines()) == 1
    curl.unlink()
    run(["wf", "r", "studio", "m"], 3)
    marker.unlink()
    run(["wf", "r", "studio", "m", "--dry-run"])
    assert not marker.exists()
    print("PASS validation, missing curl, stubbed HTTP/FK/network failures and success")
