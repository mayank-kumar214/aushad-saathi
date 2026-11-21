#!/usr/bin/env python3
"""Render all Mermaid diagrams to SVG and PNG using @mermaid-js/mermaid-cli."""

import subprocess
import sys
import io
from pathlib import Path

# Fix Windows console encoding
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

diagrams_dir = Path("docs/diagrams")
mmd_files = sorted(diagrams_dir.glob("*.mmd"))

print(f"Found {len(mmd_files)} Mermaid diagram files\n")

if not mmd_files:
    print("No .mmd files found in docs/diagrams/")
    sys.exit(1)

success_count = 0
fail_count = 0

for mmd_file in mmd_files:
    base_name = mmd_file.stem
    svg_file = diagrams_dir / f"{base_name}.svg"
    png_file = diagrams_dir / f"{base_name}.png"

    print(f"Rendering {mmd_file.name}...")

    # Render to SVG
    try:
        result_svg = subprocess.run(
            ["mmdc", "-i", str(mmd_file), "-o", str(svg_file)],
            capture_output=True,
            text=True,
            timeout=60,
            shell=True
        )
        if result_svg.returncode == 0:
            print(f"  ✓ SVG: {svg_file.name}")
        else:
            print(f"  ✗ SVG failed: {result_svg.stderr[:100]}")
            fail_count += 1
            continue
    except subprocess.TimeoutExpired:
        print(f"  ✗ SVG timeout")
        fail_count += 1
        continue
    except Exception as e:
        print(f"  ✗ SVG error: {e}")
        fail_count += 1
        continue

    # Render to PNG
    try:
        result_png = subprocess.run(
            ["mmdc", "-i", str(mmd_file), "-o", str(png_file)],
            capture_output=True,
            text=True,
            timeout=60,
            shell=True
        )
        if result_png.returncode == 0:
            print(f"  ✓ PNG: {png_file.name}")
            success_count += 1
        else:
            print(f"  ✗ PNG failed: {result_png.stderr[:100]}")
            fail_count += 1
    except subprocess.TimeoutExpired:
        print(f"  ✗ PNG timeout")
        fail_count += 1
    except Exception as e:
        print(f"  ✗ PNG error: {e}")
        fail_count += 1

print(f"\n{'='*60}")
print(f"✅ Successfully rendered: {success_count}/{len(mmd_files)} diagrams")
if fail_count > 0:
    print(f"⚠ Failed: {fail_count}")
print(f"{'='*60}\n")

if success_count == len(mmd_files):
    print("All diagrams rendered successfully!")
    print(f"Location: {diagrams_dir.resolve()}")
else:
    print("Some diagrams failed to render. Check errors above.")
    sys.exit(1)
