"""Read hook_formulas.md (the house hook formulas) into {id: {id, name, formula, example, why}}."""
import pathlib, re


def load():
    out = {}
    for block in re.split(r"^## ", (pathlib.Path(__file__).parent / "hook_formulas.md").read_text(), flags=re.M)[1:]:
        head, *lines = block.strip().splitlines()
        m = re.match(r"(H\d+)\s+(.+)", head)
        if not m:
            continue
        f = {"id": m[1], "name": m[2].strip()}
        for l in lines:
            k, _, v = l.partition(":")
            if k.strip().lower() in ("formula", "example", "why"):
                f[k.strip().lower()] = v.strip()
        out[f["id"]] = f
    return out
