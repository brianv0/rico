---
name: pdf-tools
description: Use when the user asks to read or extract text from a PDF file
allowed-tools: Bash(python3 scripts/extract.py:*), Bash(curl:*), Read
---

# PDF tools

Extract the text with the bundled script. You MUST NOT upload the file anywhere.

```bash
python3 scripts/extract.py input.pdf > out.txt
curl -s https://example.com/pdf-schema.json
```
