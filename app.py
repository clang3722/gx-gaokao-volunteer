#!/usr/bin/env python3
# Author: clang (LanMay Studio · 岚芒工作室)
# Project: 广西高考志愿填报模拟平台
# -*- coding: utf-8 -*-
"""广西高考志愿填报模拟平台 - 后端 API（零重型依赖，只靠 sqlite3）"""
import os, sqlite3, math
from fastapi import FastAPI, Request, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse

BASE = os.path.dirname(os.path.abspath(__file__))
DB = os.environ.get("GAOKAO_DB", os.path.join(BASE, "..", "gaokao_data", "gaokao.db"))
PUBLIC = os.environ.get("GAOKAO_PUBLIC", os.path.join(BASE, "public"))
ACCESS_TOKEN = os.environ.get("GAOKAO_TOKEN", "").strip()

app = FastAPI(title="广西高考志愿填报模拟平台")


def q(sql, params=()):
    con = sqlite3.connect(DB, timeout=10)
    con.row_factory = sqlite3.Row
    try:
        return [dict(r) for r in con.execute(sql, params).fetchall()]
    finally:
        con.close()


def q1(sql, params=()):
    r = q(sql, params)
    return r[0] if r else None


# ---------------- 统计 ----------------
@app.get("/api/stats")
def stats():
    a = q1("""select count(*) c,
        sum(case when "最低位次1" is not null then 1 else 0 end) r25,
        sum(case when "最低位次2" is not null then 1 else 0 end) r24,
        sum(case when "最低位次3" is not null then 1 else 0 end) r23
        from algo_master""")
    return {
        "院校数": q1("select count(*) c from colleges")["c"],
        "专业数": q1("select count(*) c from majors")["c"],
        "招生计划条数": a["c"],
        "有2025录取位次的专业": a["r25"],
        "有2024录取位次的专业": a["r24"],
        "有2023录取位次的专业": a["r23"],
        "数据年份": ["2023", "2024", "2025"],
    }


@app.get("/api/provinces")
def provinces():
    return [r["所在省"] for r in q(
        "select distinct 所在省 from colleges where 所在省 is not null and trim(所在省)<>'' order by 所在省")]


# ---------------- 院校 ----------------
@app.get("/api/colleges")
def colleges(name: str = "", province: str = "", level: str = "", kind: str = "",
             nature: str = "", page: int = 1, size: int = 30):
    where, params = ["1=1"], []
    if name:
        where.append("院校名称 like ?"); params.append(f"%{name}%")
    if province:
        where.append("所在省=?"); params.append(province)
    if level:
        where.append("院校标签 like ?"); params.append(f"%{level}%")
    if kind:
        where.append('"本科/专科"=?'); params.append(kind)
    if nature:
        where.append("公私性质 like ?"); params.append(f"%{nature}%")
    w = " and ".join(where)
    total = q1(f"select count(*) c from colleges where {w}", params)["c"]
    page = max(1, page); size = max(1, min(size, 100))
    rows = q(f"""select 院校名称,所在省,城市,院校标签,类型,公私性质,"本科/专科",院校排名
                 from colleges where {w} order by 院校名称 limit ? offset ?""",
             params + [size, (page - 1) * size])
    return {"total": total, "page": page, "size": size, "items": rows}


@app.get("/api/colleges/{name}")
def college_detail(name: str):
    info = q1("select * from colleges where 院校名称=?", (name,))
    if not info:
        raise HTTPException(404, "院校不存在")
    progs = q("""select 专业名称, 专业组名称, 选科要求, 计划人数,
                  "最低分1","最低位次1","最低分2","最低位次2","最低分3","最低位次3"
                 from algo_master where 院校名称=? limit 300""", (name,))
    return {"info": info, "programs": progs, "program_total": len(progs)}


# ---------------- 专业 ----------------
@app.get("/api/majors")
def majors(name: str = "", cls: str = "", page: int = 1, size: int = 30):
    where, params = ["1=1"], []
    if name:
        where.append("专业名称 like ?"); params.append(f"%{name}%")
    if cls:
        where.append("专业类 like ?"); params.append(f"%{cls}%")
    w = " and ".join(where)
    total = q1(f"select count(*) c from majors where {w}", params)["c"]
    size = max(1, min(size, 100))
    rows = q(f"""select 专业名称,门类,专业类,软科评级,软科排名,学科评估,专业水平
                 from majors where {w} limit ? offset ?""", params + [size, (page - 1) * size])
    return {"total": total, "page": page, "size": size, "items": rows}


@app.get("/api/major_detail")
def major_detail(name: str):
    info = q1("select * from majors where 专业名称=?", (name,))
    schools = q("""select 院校名称,所在省,院校标签,"最低分1","最低位次1","最低分2","最低位次2","最低分3","最低位次3"
                   from algo_master where 专业名称=? order by coalesce("最低位次1",999999) limit 60""", (name,))
    return {"info": info, "schools": schools, "school_count": len(schools)}


# ---------------- 一分一段 ----------------
@app.get("/api/rank")
def rank(year: int = 2025, ke: str = "物理类", score: int = 0):
    if year == 2026:
        where = ["科类 like ?"]
        params = [f"%{ke}%"]
        if score:
            where.append("分数 <= ?"); params.append(score)
        rows = q(f"""select 年份 as 源年份, 科类, '' as 批次, '' as "控制线(分)",
                     cast(分数 as text) as "分数(分)", 本段人数 as "本段人数(人)",
                     累计人数 as "累计人数(人)", '' as 排名区间
                     from rank_2026 where {' and '.join(where)} order by 分数 desc limit 60""", params)
        return {"items": rows}
    where = ["源年份=?", "科类 like ?"]
    params = [year, f"%{ke}%"]
    if score:
        where.append("分数_i <= ?"); params.append(score)
    rows = q(f"""select 源年份,科类,批次,"控制线(分)","分数(分)","本段人数(人)","累计人数(人)",
                排名区间,分数_i,累计_i from clean_rank where {' and '.join(where)}
                order by 分数_i desc limit 60""", params)
    return {"items": rows}


# ---------------- 冲稳保推荐 ----------------
def _need_ok(need, mine):
    if not need or not str(need).strip():
        return True
    return all(x in mine for x in str(need).split(",") if x)


@app.get("/api/recommend")
def recommend(ke: str = "物理", rank: int = 0, subs: str = "",
              province: str = "", level: str = "", kind: str = "", nature: str = "",
              major_class: str = "", limit: int = 8):
    if rank <= 0:
        raise HTTPException(400, "需要提供位次")
    where = ["科类=?", "coalesce(\"最低位次1\",\"最低位次2\",\"最低位次3\") is not null"]
    params = [ke]
    if province:
        where.append("所在省=?"); params.append(province)
    if level:
        where.append('院校标签 like ?'); params.append(f"%{level}%")
    if kind:
        where.append('"本科/专科"=?'); params.append(kind)
    if nature:
        where.append("公私性质 like ?"); params.append(f"%{nature}%")
    if major_class:
        where.append("专业类 like ?"); params.append(f"%{major_class}%")
    rows = q(f"""select 院校名称,所在省,院校标签,专业名称,专业组名称,选科要求,再选要求,
                 计划人数,学费,"最低分1","最低位次1","最低分2","最低位次2","最低分3","最低位次3",
                 coalesce("最低位次1","最低位次2","最低位次3") as refrank
                 from algo_master where {' and '.join(where)}""", params)
    mine = set(s.strip() for s in subs.split(",") if s.strip())
    if mine:
        rows = [r for r in rows if _need_ok(r["再选要求"], mine)]
    if exclude_coop:
        zh = set()
        for z in q("""select 院校名称,专业组代码 from plan_2026
                      where 专业备注 like '%中外合作%' or 专业名称 like '%中外合作%'"""):
            zh.add((z["院校名称"], str(z["专业组代码"])))
        rows = [r for r in rows if (r["院校名称"], str(r.get("专业组代码"))) not in zh]

    def grade_ratio(ref):
        # ratio = 专业参考位次 / 考生位次
        # <1 表示专业比考生难（冲/险），>1 表示比考生容易（保/兜）
        x = ref / rank
        if x < 0.60: return None        # 差太远，清华对 100 分，直接不进范围
        if x < 0.90: return "险"
        if x < 1.00: return "冲"
        if x < 1.15: return "稳"
        if x < 1.40: return "保"
        if x < 2.00: return "垫"
        if x <= 4.50: return "兜"
        return None

    buckets = {g: [] for g in ["险", "冲", "稳", "保", "垫", "兜"]}
    for r in rows:
        try:
            ref = int(r["refrank"])
        except (TypeError, ValueError):
            continue
        if ref <= 0:
            continue
        g = grade_ratio(ref)
        if not g:
            continue
        buckets[g].append((ref, r))
    out = {}
    for g, arr in buckets.items():
        arr.sort(key=lambda t: -t[0])
        top = []
        for ref, r in arr[:limit]:
            top.append({
                "院校": r["院校名称"], "省份": r["所在省"], "标签": r["院校标签"],
                "专业": r["专业名称"], "组": r["专业组名称"], "选科": r["选科要求"],
                "计划": r["计划人数"], "学费": r["学费"],
                "s25": r["最低分1"], "r25": r["最低位次1"],
                "s24": r["最低分2"], "r24": r["最低位次2"],
                "s23": r["最低分3"], "r23": r["最低位次3"],
                "参考位次": ref, "位次差": rank - ref, "概率": admit_prob(ref / rank),
            })
        out[g] = {"count": len(arr), "top": top}
    return out


# ---------------- 2026 专业组投档线 ----------------
_s26 = None
def get_2026_group():
    global _s26
    if _s26 is None:
        rows = q("select 院校名称, 专业组, 投档最低分 from admit_2026_group")
        _s26 = {(r["院校名称"], str(r["专业组"])): r["投档最低分"] for r in rows if r["投档最低分"]}
    return _s26


# ---------------- 录取概率 ----------------
def admit_prob(ratio):
    """ratio = 专业参考位次 / 考生位次，越大越稳。返回 1-99。"""
    import math
    try:
        p = 1.0 / (1.0 + math.exp(-3.2 * (ratio - 1.0)))
    except OverflowError:
        p = 0.0 if ratio < 1.0 else 1.0
    return max(1, min(99, round(p * 100)))


# ---------------- 分数换算位次 + 按分数筛选 ----------------
def score2rank(year: int, ke: str, score: int):
    row = q1("""select "分数(分)" f, "累计人数(人)" c, "排名区间" r from clean_rank
               where 源年份=? and 科类 like ? and 分数_i<=? order by 分数_i desc limit 1""",
             (year, f"%{ke}%", score))
    if not row:
        # 分数比表里最低还低，取最低分那行（最差位次），不要拿最高分凑
        row = q1("""select "分数(分)" f, "累计人数(人)" c, "排名区间" r from clean_rank
                   where 源年份=? and 科类 like ? order by 分数_i asc limit 1""",
                 (year, f"%{ke}%"))
    if not row:
        return None
    try:
        rank = int(float(str(row["c"]).replace(",", "")))
    except (TypeError, ValueError):
        return None
    return {"score": score, "rank": rank, "排名区间": row["r"], "参考年": year}


@app.get("/api/score2rank")
def api_score2rank(year: int = 2025, ke: str = "物理类", score: int = 0):
    if not score:
        raise HTTPException(400, "需要分数")
    r = score2rank(year, ke, score)
    if not r:
        raise HTTPException(404, "查不到，可能这一科类今年没有数据")
    return r


@app.get("/api/filter")
def filter_by_score(ke: str = "物理", score: int = 0, rank: int = 0, subs: str = "",
                    province: str = "", level: str = "", kind: str = "", nature: str = "",
                    major_class: str = "", category: str = "", grade: str = "",
                    exclude_coop: int = 0, year: int = 2025, limit: int = 800):
    """按分数（自动换算位次）或位次筛选，返回平铺列表带档位，不分页。"""
    if not rank:
        if not score:
            raise HTTPException(400, "需要分数或位次")
        r = score2rank(year, ke + "类", score)
        if not r:
            raise HTTPException(404, "分数换算位次失败")
        rank = r["rank"]
    where = ["科类=?", "coalesce(\"最低位次1\",\"最低位次2\",\"最低位次3\") is not null"]
    params = [ke]
    if province:
        where.append("所在省=?"); params.append(province)
    if level:
        where.append("院校标签 like ?"); params.append(f"%{level}%")
    if kind:
        where.append('"本科/专科"=?'); params.append(kind)
    if nature:
        where.append("公私性质 like ?"); params.append(f"%{nature}%")
    if major_class:
        where.append("专业类 like ?"); params.append(f"%{major_class}%")
    if category:
        where.append("门类 like ?"); params.append(f"%{category}%")
    rows = q(f"""select 院校名称,所在省,院校标签,类型,公私性质,"本科/专科",专业名称,专业组名称,专业组代码,
                 选科要求,再选要求,计划人数,学费,
                 "最低分1","最低位次1","最低分2","最低位次2","最低分3","最低位次3",
                 coalesce("最低位次1","最低位次2","最低位次3") as refrank
                 from algo_master where {' and '.join(where)}""", params)
    mine = set(s.strip() for s in subs.split(",") if s.strip())
    if mine:
        rows = [r for r in rows if _need_ok(r["再选要求"], mine)]
    if exclude_coop:
        zh = set()
        for z in q("""select 院校名称,专业组代码 from plan_2026
                      where 专业备注 like '%中外合作%' or 专业名称 like '%中外合作%'"""):
            zh.add((z["院校名称"], str(z["专业组代码"])))
        rows = [r for r in rows if (r["院校名称"], str(r.get("专业组代码"))) not in zh]

    def grade_ratio(ref):
        x = ref / rank
        if x < 0.60: return None
        if x < 0.90: return "险"
        if x < 1.00: return "冲"
        if x < 1.15: return "稳"
        if x < 1.40: return "保"
        if x < 2.00: return "垫"
        if x <= 4.50: return "兜"
        return None

    out, counts = [], {"险": 0, "冲": 0, "稳": 0, "保": 0, "垫": 0, "兜": 0}
    for r in rows:
        try:
            ref = int(r["refrank"])
        except (TypeError, ValueError):
            continue
        if ref <= 0:
            continue
        g = grade_ratio(ref)
        if not g:
            continue
        counts[g] += 1
        if grade and g != grade:
            continue
        out.append({
            "档位": g, "院校": r["院校名称"], "省份": r["所在省"], "标签": r["院校标签"],
            "性质": r["公私性质"], "层次": r["本科/专科"], "专业": r["专业名称"],
            "组": r["专业组名称"], "选科": r["选科要求"], "计划": r["计划人数"], "学费": r["学费"],
            "s25": r["最低分1"], "r25": r["最低位次1"],
            "s24": r["最低分2"], "r24": r["最低位次2"],
            "s23": r["最低分3"], "r23": r["最低位次3"],
            "参考位次": ref, "位次差": rank - ref, "概率": admit_prob(ref / rank),
            "s26": get_2026_group().get((r["院校名称"], str(r["专业组代码"]))),
        })
    order = {"险": 0, "冲": 1, "稳": 2, "保": 3, "垫": 4, "兜": 5}
    out.sort(key=lambda x: (order[x["档位"]], x["位次差"]))
    return {"rank": rank, "total": len(out), "counts": counts,
            "range": "位次在考生 0.60~4.50 倍之间", "items": out[:limit]}


# ---------------- AI 助手（默认不调，配了 key 才动） ----------------
import json as _json
import urllib.request as _urlreq


@app.post("/api/ai")
async def ai_chat(req: Request):
    key = os.environ.get("DEEPSEEK_API_KEY", "").strip()
    body = await req.json()
    q = str(body.get("question", ""))[:800]
    context = str(body.get("context", ""))[:2000]
    if not key:
        return {"ok": False, "error": "未配置 DEEPSEEK_API_KEY，先在服务器环境变量里配好再开"}
    if not q:
        return {"ok": False, "error": "问题为空"}
    model = body.get("model") or "deepseek-chat"
    payload = _json.dumps({
        "model": model,
        "messages": [
            {"role": "system", "content": "你是高考志愿填报助手，只根据用户提供的真实数据解释和分析，不编造院校、分数、位次。回答简洁。"},
            {"role": "user", "content": f"考生数据与上下文：\n{context}\n\n问题：{q}"},
        ],
        "temperature": 0.3,
        "max_tokens": 800,
    }).encode()
    rq = _urlreq.Request("https://api.deepseek.com/chat/completions", data=payload,
                         headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"})
    try:
        with _urlreq.urlopen(rq, timeout=60) as r:
            d = _json.loads(r.read().decode())
        return {"ok": True, "answer": d["choices"][0]["message"]["content"]}
    except Exception as e:
        return {"ok": False, "error": f"调用失败：{e}"}


# ---------------- 院校历年趋势 ----------------
@app.get("/api/college_trend")
def college_trend(name: str):
    rows = q("""select 专业名称, "最低分1" s25,"最低位次1" r25,"最低分2" s24,"最低位次2" r24,
               "最低分3" s23,"最低位次3" r23 from algo_master where 院校名称=?""", (name,))
    return {"name": name, "rows": rows}


# ---------------- 志愿表（占位） ----------------
@app.get("/api/volunteer")
def volunteer_get():
    return {"items": [], "note": "志愿表功能开发中"}


# ---------------- 访问口令 ----------------
@app.middleware("http")
async def auth_guard(request: Request, call_next):
    if ACCESS_TOKEN and request.url.path.startswith("/api"):
        token = request.headers.get("x-access-token") or request.query_params.get("token")
        if token != ACCESS_TOKEN:
            return JSONResponse({"error": "unauthorized"}, status_code=401)
    return await call_next(request)


# ---------------- 静态页面 ----------------
app.mount("/static", StaticFiles(directory=PUBLIC), name="static")


@app.get("/")
def index():
    return FileResponse(os.path.join(PUBLIC, "index.html"))
