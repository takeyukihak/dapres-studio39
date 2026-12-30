from pathlib import Path
import json,subprocess,sys
base=Path(__file__).resolve().parent
data=subprocess.check_output([sys.argv[1] if len(sys.argv)>1 else "esbuild","bridge.js","--bundle","--format=iife","--minify","--target=es2020","--charset=ascii"],cwd=base)
(base/'program.inc').write_text("static const char program[]="+json.dumps(data.decode()).replace("?",r"\?")+";\n")
