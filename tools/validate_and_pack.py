import argparse
import glob
import json
import os
import subprocess
import sys
import zipfile


def check_json_files(errors):
    files = glob.glob("BP/**/*.json", recursive=True) + glob.glob("RP/**/*.json", recursive=True)
    for path in files:
        try:
            with open(path, "r", encoding="utf-8") as f:
                json.load(f)
        except Exception as exc:
            errors.append(f"Invalid JSON in {path}: {exc}")
    return len(files)


def check_js_files(errors):
    files = glob.glob("BP/scripts/**/*.js", recursive=True)
    for path in files:
        res = subprocess.run(["node", "--check", path], capture_output=True, text=True)
        if res.returncode != 0:
            errors.append(f"JS syntax error in {path}: {res.stderr.strip()}")
    return len(files)


def check_recipes(errors):
    files = glob.glob("BP/recipes/*.json")
    for path in files:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        recipe = data.get("minecraft:recipe_shaped") or data.get("minecraft:recipe_shapeless")
        if recipe is not None and not recipe.get("unlock"):
            errors.append(f"Recipe missing 'unlock' array (required in 1.20.10+): {path}")


def check_manifests_and_icons(errors):
    for pack in ("BP", "RP"):
        icon_path = os.path.join(pack, "pack_icon.png")
        if not os.path.isfile(icon_path):
            errors.append(f"Missing {icon_path}")

    with open("BP/manifest.json", "r", encoding="utf-8") as f:
        bp_manifest = json.load(f)
    with open("RP/manifest.json", "r", encoding="utf-8") as f:
        rp_manifest = json.load(f)

    rp_uuid = rp_manifest["header"]["uuid"]
    rp_ver = rp_manifest["header"]["version"]
    deps = bp_manifest.get("dependencies", [])
    if not any(d.get("uuid") == rp_uuid and d.get("version") == rp_ver for d in deps):
        errors.append("BP/manifest.json does not depend on matching RP uuid/version")


def check_textures(errors):
    item_tex_path = "RP/textures/item_texture.json"
    if os.path.isfile(item_tex_path):
        with open(item_tex_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        for key, entry in data.get("texture_data", {}).items():
            tex = entry.get("textures")
            if isinstance(tex, str) and not os.path.isfile(os.path.join("RP", f"{tex}.png")):
                errors.append(f"Missing item texture for {key}: RP/{tex}.png")

    for ent_path in glob.glob("RP/entity/*.json"):
        with open(ent_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        textures = data.get("minecraft:client_entity", {}).get("description", {}).get("textures", {})
        for key, tex in textures.items():
            if not os.path.isfile(os.path.join("RP", f"{tex}.png")):
                errors.append(f"Missing entity texture for {key}: RP/{tex}.png")


def build_mcaddon(out_name):
    count = 0
    with zipfile.ZipFile(out_name, "w", zipfile.ZIP_DEFLATED) as zf:
        for folder in ("BP", "RP"):
            for root, _, files in os.walk(folder):
                for file in sorted(files):
                    full_path = os.path.join(root, file)
                    zf.write(full_path, full_path.replace(os.sep, "/"))
                    count += 1
    return count, os.path.getsize(out_name)


def main():
    parser = argparse.ArgumentParser(description="Validate BP/RP assets and package .mcaddon")
    parser.add_argument("--out", default="AI-Army-Players-phase1.mcaddon", help="Output .mcaddon filename")
    args = parser.parse_args()

    errors = []
    json_count = check_json_files(errors)
    js_count = check_js_files(errors)
    check_recipes(errors)
    check_manifests_and_icons(errors)
    check_textures(errors)

    if errors:
        print("VALIDATION FAILED:")
        for err in errors:
            print(f"  - {err}")
        sys.exit(1)

    packed_count, size_bytes = build_mcaddon(args.out)
    print(f"VALIDATION PASSED: {json_count} JSON, {js_count} JS files checked, 0 errors.")
    print(f"PACKED: {args.out} ({packed_count} files, {size_bytes} bytes)")


if __name__ == "__main__":
    main()
