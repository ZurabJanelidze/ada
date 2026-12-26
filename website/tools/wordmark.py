"""Shared wordmark for static page labels, the offline opener and editor UI."""
from pathlib import Path

STYLE = (Path(__file__).resolve().parents[1] / 'public/assets/wordmark.css').read_text(encoding='utf-8')
MARK = '<span class="wordmark"><span>[</span>ADA<span>]</span></span>'
