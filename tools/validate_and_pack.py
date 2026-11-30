#!/usr/bin/env python3
"""Automated Build & Validation Gate for AI Army Players (Bedrock 1.21.x)."""
import argparse
import glob
import json
import os
import subprocess
import sys
import zipfile


def fail(errors, msg):
    print(f"[FAIL] {msg}")
    errors.append(msg)


def validate():
    errors = []

    # 1. Validate all JSON files
    json_files = glob.glob("BP/**/*.json", recursive=True) + glob.glob("RP/**/*.json", recursive=True)
    for path in json_files:
        try:
            with open(path, "r", encoding="utf-8") as f:
                json.load(f)
        except Exception as e:
            fail(errors, f"Invalid JSON in {path}: {e}")

    # 2. Validate manifest UUID & version linkage
    try:
        with open("BP/manifest.json", "r", encoding="utf-8") as f:
            bp_man = json.load(f)
        with open("RP/manifest.json", "r", encoding="utf-8") as f:
            rp_man = json.load(f)
        rp_uuid = rp_man["header"]["uuid"]
        rp_ver = rp_man["header"]["version"]
        deps = bp_man.get("dependencies", [])
        if not any(d.get("uuid") == rp_uuid and d.get("version") == rp_ver for d in deps):
            fail(errors, f"BP/manifest.json dependency does not match RP UUID={rp_uuid} version={rp_ver}")
    except Exception as e:
        fail(errors, f"Manifest check failed: {e}")

    # 3. Validate pack_icon.png in both BP and RP
    for icon in ("BP/pack_icon.png", "RP/pack_icon.png"):
        if not os.path.isfile(icon):
            fail(errors, f"Missing {icon}")

    # 4. Validate recipe unlock conditions (Bedrock 1.20.10+)
    for rpath in glob.glob("BP/recipes/*.json"):
        with open(rpath, "r", encoding="utf-8") as f:
            data = json.load(f)
        recipe = data.get("minecraft:recipe_shaped") or data.get("minecraft:recipe_shapeless")
        if recipe and not recipe.get("unlock"):
            fail(errors, f"Recipe {rpath} is missing required 'unlock' field")

    # 5. Validate referenced RP textures exist
    if os.path.isfile("RP/textures/item_texture.json"):
        with open("RP/textures/item_texture.json", "r", encoding="utf-8") as f:
            itex = json.load(f)
        for key, entry in itex.get("texture_data", {}).items():
            tex = entry.get("textures")
            if isinstance(tex, str) and not os.path.isfile(os.path.join("RP", tex + ".png")):
                fail(errors, f"Missing item texture RP/{tex}.png for {key}")

    for epath in glob.glob("RP/entity/*.json"):
        with open(epath, "r", encoding="utf-8") as f:
            edata = json.load(f)
        textures = edata.get("minecraft:client_entity", {}).get("description", {}).get("textures", {})
        for key, tex in textures.items():
            if not os.path.isfile(os.path.join("RP", tex + ".png")):
                fail(errors, f"Missing entity texture RP/{tex}.png for {key} in {epath}")

    # 6. Validate all JS files with node --check
    for js_path in glob.glob("BP/scripts/**/*.js", recursive=True):
        res = subprocess.run(["node", "--check", js_path], capture_output=True, text=True)
        if res.returncode != 0:
            fail(errors, f"JS syntax error in {js_path}: {res.stderr.strip()}")

    return errors


def pack(out_name):
    with zipfile.ZipFile(out_name, "w", zipfile.ZIP_DEFLATED) as zf:
        for folder in ("BP", "RP"):
            for root, _, files in os.walk(folder):
                for file in files:
                    full_path = os.path.join(root, file)
                    zf.write(full_path, full_path.replace(os.sep, "/"))
    print(f"[OK] Packed {out_name} ({os.path.getsize(out_name)} bytes)")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="AI-Army-Players-phase1.mcaddon")
    args = parser.parse_args()

    errors = validate()
    if errors:
        print(f"Validation failed with {len(errors)} error(s).")
        sys.exit(1)

    print("[OK] All JSON, JS, manifest, recipe unlock, pack_icon, and texture checks passed!")
    pack(args.out)


if __name__ == "__main__":
    main()
