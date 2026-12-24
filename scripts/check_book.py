"""静态格式自检：不依赖其他分块是否完成，检查单个或多个 jXX 文件的宏结构、行格式与标点。
用法：D:\\Python312\\python.exe scripts\\check_book.py [j02 j03 ...]（缺省检查所有非空 j 文件）
"""
import re
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parent.parent
BOOK_DIR = ROOT / "src" / "book"

EVENT_OPS = [
    "转身", "入门", "出门", "掌家", "宠爱", "定签", "进银", "使银", "开铺", "闭铺",
    "靠山", "失靠山", "授官", "罢官", "害命", "自裁", "超度", "索命", "托梦", "起因", "了结",
]


def strip_strings(line: str) -> str:
    return re.sub(r'"(?:[^"\\]|\\.)*"', '""', line)


def find_calls(src: str, macro: str) -> list[tuple[int, str]]:
    """Return (start_line, full_call_text) for macro!( ... ) occurrences."""
    out = []
    for m in re.finditer(rf"\b{re.escape(macro)}!\s*\(", src):
        start = m.start()
        line = src.count("\n", 0, start) + 1
        i = m.end() - 1
        depth = 0
        in_str = False
        esc = False
        while i < len(src):
            ch = src[i]
            if in_str:
                if esc:
                    esc = False
                elif ch == "\\":
                    esc = True
                elif ch == '"':
                    in_str = False
            else:
                if ch == '"':
                    in_str = True
                elif ch == "(":
                    depth += 1
                elif ch == ")":
                    depth -= 1
                    if depth == 0:
                        out.append((line, src[start : i + 1]))
                        break
            i += 1
        else:
            raise ValueError(f"未闭合的宏调用 {macro}! 起始行 {line}")
    return out


def check_file(path: Path) -> list[str]:
    errs: list[str] = []
    src = path.read_text(encoding="utf-8")
    label = path.stem
    for i, line in enumerate(src.splitlines(), 1):
        bare = strip_strings(line)
        for bad in ("（", "）", "，", "；", "："):
            if bad in bare:
                errs.append(f"{label}.rs:{i} 代码里混入全角标点 {bad}：{line.strip()}")
        if "，" in line and line.strip().startswith(tuple(EVENT_OPS)):
            # allow Chinese comma inside string literal only; strip_strings above already checked bare
            pass

    chapters = find_calls(src, "回")
    if not chapters:
        if "j01" not in label and "j02" not in label and "j03" not in label and "j04" not in label and "j05" not in label and "j06" not in label and "j07" not in label and "j08" not in label and "j09" not in label and "j10" not in label:
            pass
        return errs

    nums = []
    total_ev = 0
    for line_no, call in chapters:
        m = re.match(r'回!\(\s*(\d+)\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,', call)
        if not m:
            errs.append(f"{label}.rs:{line_no} 回! 头部参数不合规（应为 回!(数字, \"回目\", \"副题\", 幕!...)）：{call[:60]}")
            continue
        num = int(m.group(1))
        nums.append((num, line_no))
        title = m.group(2)
        if "  " in title or title.startswith(" ") or title.endswith(" ") or " " not in title:
            errs.append(f"{label}.rs:{line_no} 回目须为「上句 下句」中间恰好一个英文空格：{title}")

        scenes = find_calls(call, "幕")
        if not (3 <= len(scenes) <= 5):
            errs.append(f"{label}.rs:{line_no} 第{num}回幕数={len(scenes)}，须在 3..=5 之间")
        for s_line_rel, sc in scenes:
            s_abs = src[: src.find(call, 0) + s_line_rel].count("\n") + 1 if call in src else line_no
            # compute exact line from offset in call relative to src via find_calls positions instead:
            idx_in_call = call.find(sc)
            abs_line = line_no + call[:idx_in_call].count("\n")
            body = sc[sc.index("(") + 1 : -1]
            # split top-level comma-separated arguments respecting strings, brackets, parens
            args, buf, depth, in_str, esc = [], [], 0, False, False
            for ch in body:
                if in_str:
                    buf.append(ch)
                    if esc:
                        esc = False
                    elif ch == "\\":
                        esc = True
                    elif ch == '"':
                        in_str = False
                else:
                    if ch == '"':
                        in_str = True
                        buf.append(ch)
                    elif ch in "([":
                        depth += 1
                        buf.append(ch)
                    elif ch in ")]":
                        depth -= 1
                        buf.append(ch)
                    elif ch == "," and depth == 0:
                        args.append("".join(buf).strip())
                        buf = []
                    else:
                        buf.append(ch)
            tail = "".join(buf).strip()
            if tail:
                args.append(tail)
            if len(args) < 3 or not args[0].startswith('"') or not args[1].startswith("["):
                errs.append(f"{label}.rs:{abs_line} 幕! 参数格式错误（应为 幕!(\"地点\", [...], \"正文1\", \"正文2\")）")
                continue
            ev_block = args[1][1:-1]
            ev_lines = [l for l in ev_block.splitlines() if l.strip()]
            # exclude bracket-only lines
            ev_items = [l for l in ev_lines if l.strip() not in ("[", "]")]
            prose = args[2:]
            if not (2 <= len(prose) <= 3):
                errs.append(f"{label}.rs:{abs_line} 幕! 正文段数={len(prose)}，须为 2 或 3 段")
            for p in prose:
                pm = re.match(r'^"([^"]+)"$', p.strip())
                if not pm or not (45 <= len(pm.group(1)) <= 180):
                    errs.append(f"{label}.rs:{abs_line} 正文段须为 45–180 字的单行字符串字面量（当前长度 {len(p)}）")
            if not (3 <= len(ev_items) <= 8):
                errs.append(f"{label}.rs:{abs_line} 幕内指令数={len(ev_items)}，须在 3..=8 之间")
            for it in ev_items:
                s = it.strip()
                total_ev += 1
                if not s.endswith(","):
                    errs.append(f"{label}.rs:{abs_line} 指令行末尾缺英文逗号：{s}")
                inner = s[:-1].strip()
                op = inner.split("(")[0].strip() if "(" in inner else inner
                if op not in EVENT_OPS:
                    errs.append(f"{label}.rs:{abs_line} 未知指令 {op}：{s}")
                # check args of instruction separated by ', ' (no weird comma spacing)
                if "，" in inner and inner.count('"') < 2:
                    errs.append(f"{label}.rs:{abs_line} 指令参数用了中文逗号：{s}")

    # check every non-blank line between first [ and last ] that isn't structural is an instruction line
    lines = src.splitlines()
    for i, l in enumerate(lines, 1):
        t = l.strip()
        if not t or t.startswith("//") or t.startswith("#[") or t.startswith("use ") or t.startswith("pub ") or t in ("", "[", "];"):
            continue
        if t.startswith("回!(") or t.startswith("幕!(\""):
            continue
        if t in ("),", "],", ")," ):
            continue
        # lines that close a macro on their own: ],
        if t.startswith("],") or t.startswith("))"):
            continue
        # instruction line expected
        if not t.endswith(",") and not t.endswith(");"):
            errs.append(f"{label}.rs:{i} 非结构行未以逗号收尾（可能一行写了多条或漏逗号）：{t}")

    if nums:
        ns = [n for n, _ in nums]
        expected = list(range(ns[0], ns[0] + len(ns)))
        if ns != expected:
            errs.append(f"{label}.rs 回号不连续：实际 {ns}，期望 {expected}")
    return errs, len(chapters), total_ev


def main():
    args = sys.argv[1:]
    if args:
        files = [BOOK_DIR / (a if a.endswith(".rs") else f"{a}.rs") for a in args]
    else:
        files = sorted(BOOK_DIR.glob("j[0-9][0-9].rs"))
    all_errs = []
    total_c = 0
    total_e = 0
    for f in files:
        if not f.exists():
            print(f"缺失文件 {f}")
            continue
        errs, c, e = check_file(f)
        all_errs.extend(errs)
        total_c += c
        total_e += e
        print(f"{f.name}: 回={c} 指令={e} 错误={len(errs)}")
    if all_errs:
        print("\n".join(all_errs[:80]))
        sys.exit(1)
    print("FORMAT_CHECK_PASS")


if __name__ == "__main__":
    main()
