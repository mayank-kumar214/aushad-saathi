#!/usr/bin/env python3
"""Extract Mermaid diagrams from PROJECT_OVERVIEW.md and save as individual files."""

import re
import sys
import io
from pathlib import Path

# Fix Windows console encoding
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

# Read the markdown file
md_path = Path("docs/PROJECT_OVERVIEW.md")
with open(md_path, 'r', encoding='utf-8') as f:
    content = f.read()

# Find all mermaid code blocks
pattern = r'```mermaid\n(.*?)\n```'
matches = re.findall(pattern, content, re.DOTALL)

print(f"Found {len(matches)} Mermaid diagrams\n")

# Define diagram names in order
diagram_names = [
    "01-system-context",
    "02-user-journey",
    "03-workflow",
    "04-data-flow",
    "05-architecture",
    "06-sequence",
    "07-data-model",
    "08-deployment"
]

# Create output directory
output_dir = Path("docs/diagrams")
output_dir.mkdir(parents=True, exist_ok=True)

# Save each diagram as a separate .mmd file
for idx, diagram_content in enumerate(matches):
    if idx < len(diagram_names):
        name = diagram_names[idx]
        output_file = output_dir / f"{name}.mmd"

        with open(output_file, 'w', encoding='utf-8') as f:
            f.write(diagram_content)

        print(f"✓ Saved {output_file}")
    else:
        print(f"⚠ Skipping extra diagram {idx + 1}")

print(f"\n✅ Extracted {min(len(matches), len(diagram_names))} diagrams to {output_dir}/")
print("\nNext: Run the rendering script to generate SVG and PNG files")
