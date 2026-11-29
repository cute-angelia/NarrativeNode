"""Cross-platform native OS file dialog helper.

On macOS (and Linux), AppKit / Tk forbids initialising ``Tk`` / ``NSWindow``
on any thread other than the main thread — calling ``tkinter.filedialog`` inside
``asyncio.to_thread`` crashes the FastAPI process with
``NSInternalInconsistencyException``. Running the dialog inside an isolated
child process executes Tk on that child's main thread and keeps any GUI crash
from taking down the backend server. On Windows, ``asyncio.to_thread`` works
safely and avoids spawning an extra Python interpreter.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import sys
from pathlib import Path
from typing import Any, Optional

logger = logging.getLogger(__name__)

_NN_ICON_PATH = Path(__file__).resolve().parents[2] / "assets" / "NN.ico"


def _normalize_filetypes(filetypes: Optional[list[Any]]) -> Optional[list[tuple[str, Any]]]:
    """Convert JSON-deserialized filetype entries back into Tkinter tuples."""
    if not filetypes:
        return None
    normalized: list[tuple[str, Any]] = []
    for entry in filetypes:
        if not isinstance(entry, (list, tuple)) or len(entry) != 2:
            continue
        label, exts = entry
        if isinstance(exts, list):
            exts = tuple(exts)
        normalized.append((str(label), exts))
    return normalized or None


def _apply_dialog_icon(root: Any, icon_path: Path = _NN_ICON_PATH) -> None:
    """Apply NarrativeNode `.ico` to the hidden Tk root (best-effort)."""
    try:
        if icon_path.is_file():
            root.iconbitmap(default=str(icon_path))
    except Exception:
        pass


def _build_dialog_kwargs(payload: dict[str, Any], include_filetypes: bool = True) -> dict[str, Any]:
    kwargs: dict[str, Any] = {}
    if payload.get("title"):
        kwargs["title"] = payload["title"]
    initialdir = payload.get("initialdir")
    if initialdir and os.path.isdir(initialdir):
        kwargs["initialdir"] = initialdir
    if include_filetypes:
        filetypes = _normalize_filetypes(payload.get("filetypes"))
        if filetypes:
            kwargs["filetypes"] = filetypes
    return kwargs


def _run_tk_dialog(payload: dict[str, Any]) -> Optional[str]:
    """Execute the requested Tkinter file dialog on the current thread."""
    mode = payload.get("mode")
    root = None
    try:
        import tkinter as tk
        from tkinter import filedialog

        root = tk.Tk()
        if mode == "selftest":
            root.withdraw()
            root.update_idletasks()
            return "__selftest_ok__"

        _apply_dialog_icon(root)
        root.withdraw()
        root.attributes("-topmost", True)
        if sys.platform == "darwin":
            root.lift()
            root.update_idletasks()

        if mode == "open":
            kwargs = _build_dialog_kwargs(payload, include_filetypes=True)
            try:
                chosen = filedialog.askopenfilename(parent=root, **kwargs)
            except tk.TclError:
                chosen = filedialog.askopenfilename(
                    parent=root, **_build_dialog_kwargs(payload, include_filetypes=False)
                )
            return str(chosen) if chosen else None

        if mode == "save":
            kwargs = _build_dialog_kwargs(payload, include_filetypes=True)
            if payload.get("defaultextension"):
                kwargs["defaultextension"] = payload["defaultextension"]
            if payload.get("initialfile"):
                kwargs["initialfile"] = payload["initialfile"]
            try:
                chosen = filedialog.asksaveasfilename(parent=root, **kwargs)
            except tk.TclError:
                fallback_kwargs = _build_dialog_kwargs(payload, include_filetypes=False)
                if payload.get("defaultextension"):
                    fallback_kwargs["defaultextension"] = payload["defaultextension"]
                if payload.get("initialfile"):
                    fallback_kwargs["initialfile"] = payload["initialfile"]
                chosen = filedialog.asksaveasfilename(parent=root, **fallback_kwargs)
            return str(chosen) if chosen else None

        logger.warning("Unknown native dialog mode: %r", mode)
        return None
    except Exception as exc:
        logger.warning("Native file dialog failed: %s", exc)
        return None
    finally:
        if root is not None:
            try:
                root.destroy()
            except Exception:
                pass


async def _invoke_subprocess(payload: dict[str, Any]) -> Optional[str]:
    """Run ``_run_tk_dialog`` in a dedicated Python child process (main thread)."""
    try:
        proc = await asyncio.create_subprocess_exec(
            sys.executable,
            str(Path(__file__).resolve()),
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        raw_input = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        stdout_bytes, stderr_bytes = await proc.communicate(raw_input)
    except Exception as exc:
        logger.warning("Failed to spawn native dialog subprocess: %s", exc)
        return None

    stderr_text = stderr_bytes.decode("utf-8", errors="replace").strip()
    if proc.returncode != 0:
        logger.warning(
            "Native dialog subprocess exited with code %s: %s",
            proc.returncode,
            stderr_text,
        )
        return None

    stdout_text = stdout_bytes.decode("utf-8", errors="replace").strip()
    if not stdout_text:
        if stderr_text:
            logger.warning("Native dialog subprocess returned empty stdout: %s", stderr_text)
        return None

    last_line = stdout_text.splitlines()[-1].strip()
    try:
        parsed = json.loads(last_line)
    except Exception as exc:
        logger.warning("Failed to parse native dialog output (%r): %s", last_line, exc)
        return None

    path = parsed.get("path") if isinstance(parsed, dict) else None
    return str(path) if path else None


async def _dispatch_dialog(payload: dict[str, Any]) -> Optional[str]:
    if sys.platform == "win32":
        return await asyncio.to_thread(_run_tk_dialog, payload)
    return await _invoke_subprocess(payload)


async def open_file_dialog(
    title: str,
    filetypes: Optional[list[Any]] = None,
    initialdir: Optional[str] = None,
) -> Optional[str]:
    """Show a native OS open-file dialog and return the chosen path or None."""
    payload: dict[str, Any] = {
        "mode": "open",
        "title": title,
        "filetypes": filetypes,
        "initialdir": initialdir,
    }
    return await _dispatch_dialog(payload)


async def save_file_dialog(
    title: str,
    defaultextension: str = ".nnz",
    filetypes: Optional[list[Any]] = None,
    initialfile: Optional[str] = None,
    initialdir: Optional[str] = None,
) -> Optional[str]:
    """Show a native OS save-file dialog and return the chosen path or None."""
    payload: dict[str, Any] = {
        "mode": "save",
        "title": title,
        "defaultextension": defaultextension,
        "filetypes": filetypes,
        "initialfile": initialfile,
        "initialdir": initialdir,
    }
    return await _dispatch_dialog(payload)


if __name__ == "__main__":
    raw = sys.stdin.read()
    try:
        req = json.loads(raw) if raw.strip() else {}
    except Exception:
        req = {}
    res = _run_tk_dialog(req if isinstance(req, dict) else {})
    sys.stdout.write(json.dumps({"path": res}, ensure_ascii=False) + "\n")
    sys.stdout.flush()
