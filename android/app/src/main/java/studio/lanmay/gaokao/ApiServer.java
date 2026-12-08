// Author: clang (LanMay Studio · 岚芒工作室)
package studio.lanmay.gaokao;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashMap;
import java.util.Map;

import fi.iki.elonen.NanoHTTPD;

/** 本地 API 服务：把网页版 FastAPI 的几个接口在手机上用 SQLite 重实现 */
public class ApiServer extends NanoHTTPD {

    private final SQLiteDatabase db;

    public ApiServer(SQLiteDatabase db, int port) {
        super("127.0.0.1", port);
        this.db = db;
    }

    private JSONArray q(String sql, String... args) throws Exception {
        JSONArray arr = new JSONArray();
        Cursor c = null;
        try {
            c = db.rawQuery(sql, args);
            String[] cols = c.getColumnNames();
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                for (int i = 0; i < cols.length; i++) {
                    switch (c.getType(i)) {
                        case Cursor.FIELD_TYPE_INTEGER: o.put(cols[i], c.getLong(i)); break;
                        case Cursor.FIELD_TYPE_FLOAT: o.put(cols[i], c.getDouble(i)); break;
                        case Cursor.FIELD_TYPE_NULL: o.put(cols[i], JSONObject.NULL); break;
                        default: o.put(cols[i], c.getString(i));
                    }
                }
                arr.put(o);
            }
        } catch (Exception e) {
            // 忽略单条查询失败
        } finally {
            if (c != null) c.close();
        }
        return arr;
    }

    private JSONObject q1(String sql, String... args) throws Exception {
        JSONArray a = q(sql, args);
        return a.length() > 0 ? a.optJSONObject(0) : null;
    }

    private static long l(JSONObject o, String k) {
        if (o == null || !o.has(k) || o.isNull(k)) return 0;
        return o.optLong(k);
    }

    private static String s(Map<String, String> p, String k, String def) {
        String v = p.get(k);
        return (v == null || v.isEmpty()) ? def : v;
    }

    private static int i(Map<String, String> p, String k, int def) {
        try { return Integer.parseInt(p.getOrDefault(k, "" + def)); } catch (Exception e) { return def; }
    }

    private int score2rank(int year, String ke, int score) throws Exception {
        String col = (year == 2026) ? "分数" : "分数_i";
        String cnt = (year == 2026) ? "累计人数" : "累计_i";
        String table = (year == 2026) ? "rank_2026" : "clean_rank";
        String yearCol = (year == 2026) ? "年份" : "源年份";
        JSONObject r = q1("select " + cnt + " c from " + table + " where " + yearCol + "=? and 科类 like ? and " + col + "<=? order by " + col + " desc limit 1",
                "" + year, "%" + ke + "%", "" + score);
        if (r == null) {
            r = q1("select " + cnt + " c from " + table + " where " + yearCol + "=? and 科类 like ? order by " + col + " asc limit 1",
                    "" + year, "%" + ke + "%");
        }
        return r == null ? 0 : (int) l(r, "c");
    }

    private static String gradeRatio(long ref, int rank) {
        if (rank <= 0) return null;
        double x = (double) ref / rank;
        if (x < 0.60) return null;
        if (x < 0.90) return "险";
        if (x < 1.00) return "冲";
        if (x < 1.15) return "稳";
        if (x < 1.40) return "保";
        if (x < 2.00) return "垫";
        if (x <= 4.50) return "兜";
        return null;
    }

    private static int admitProb(long ref, int rank) {
        if (rank <= 0) return 0;
        double x = (double) ref / rank;
        double p;
        try { p = 1.0 / (1.0 + Math.exp(-3.2 * (x - 1.0))); } catch (Exception e) { p = x < 1 ? 0 : 1; }
        int v = (int) Math.round(p * 100);
        return Math.max(1, Math.min(99, v));
    }

    @Override
    public Response serve(IHTTPSession session) {
        String path = session.getUri();
        Map<String, String> p = new HashMap<>(session.getParms());
        try {
            if (path.equals("/api/stats")) return json(stats());
            if (path.equals("/api/provinces")) return raw(provinces());
            if (path.equals("/api/filter")) return json(filter(p));
            if (path.equals("/api/recommend")) return json(recommend(p));
            if (path.equals("/api/score2rank")) return json(score2rankApi(p));
            if (path.equals("/api/rank")) return json(rank(p));
            if (path.equals("/api/colleges")) return json(colleges(p));
            if (path.startsWith("/api/colleges/")) return json(collegeDetail(java.net.URLDecoder.decode(path.substring("/api/colleges/".length()), "UTF-8")));
            if (path.equals("/api/majors")) return json(majors(p));
            if (path.equals("/api/college_trend")) return json(trend(p));
            if (path.equals("/api/major_detail")) return json(majorDetail(p));
            if (path.equals("/api/volunteer")) return json(new JSONObject().put("items", new JSONArray()));
            if (path.equals("/api/ai")) return json(new JSONObject().put("ok", false).put("error", "APP 版没接 AI"));
            return staticFile(path);
        } catch (Exception e) {
            JSONObject o = new JSONObject();
            try { o.put("error", e.getMessage()); } catch (Exception ignored) {}
            return json(o, Response.Status.INTERNAL_ERROR);
        }
    }

    private Response raw(JSONArray a) {
        Response r = newFixedLengthResponse(Response.Status.OK, "application/json; charset=utf-8", a.toString());
        r.addHeader("Access-Control-Allow-Origin", "*");
        return r;
    }

    private Response json(JSONObject o) { return json(o, Response.Status.OK); }
    private Response json(JSONObject o, Response.Status st) {
        Response r = newFixedLengthResponse(st, "application/json; charset=utf-8", o.toString());
        r.addHeader("Access-Control-Allow-Origin", "*");
        return r;
    }

    private Response staticFile(String path) {
        if (path.equals("/") || path.isEmpty()) path = "/index.html";
        // index.html 里引用的是 /static/xxx，映射到 assets/app/xxx
        if (path.startsWith("/static/")) path = path.substring("/static".length());
        String asset = "app" + path;
        try {
            // 由 MainActivity 注入的 assets 读取器替代
            if (AssetsHolder.reader != null) {
                byte[] data = AssetsHolder.reader.read(asset);
                if (data != null) {
                    String mime = path.endsWith(".js") ? "application/javascript; charset=utf-8"
                            : path.endsWith(".css") ? "text/css; charset=utf-8"
                            : "text/html; charset=utf-8";
                    return newFixedLengthResponse(Response.Status.OK, mime, new java.io.ByteArrayInputStream(data), data.length);
                }
            }
            return newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain", "not found");
        } catch (Exception e) {
            return newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain", "not found");
        }
    }

    /** 由 MainActivity 注入，从 assets 读前端文件 */
    public static class AssetsHolder {
        public interface Reader { byte[] read(String name); }
        public static Reader reader;
    }

    // ---------------- 各接口 ----------------

    private JSONObject stats() throws Exception {
        JSONObject a = q1("select count(*) c, sum(case when \"最低位次1\" is not null then 1 else 0 end) r25, " +
                "sum(case when \"最低位次2\" is not null then 1 else 0 end) r24, " +
                "sum(case when \"最低位次3\" is not null then 1 else 0 end) r23 from algo_master");
        JSONObject o = new JSONObject();
        try {
            o.put("院校数", l(q1("select count(*) c from colleges"), "c"));
            o.put("专业数", l(q1("select count(*) c from majors"), "c"));
            o.put("招生计划条数", l(a, "c"));
            o.put("有2025录取位次的专业", l(a, "r25"));
            o.put("有2024录取位次的专业", l(a, "r24"));
            o.put("有2023录取位次的专业", l(a, "r23"));
        } catch (Exception ignored) {}
        return o;
    }

    private JSONArray provinces() throws Exception {
        JSONArray arr = new JSONArray();
        JSONArray rows = q("select distinct 所在省 from colleges where 所在省 is not null and trim(所在省)<>'' order by 所在省");
        for (int i = 0; i < rows.length(); i++) arr.put(rows.optJSONObject(i).optString("所在省"));
        return arr;
    }

    private JSONObject score2rankApi(Map<String, String> p) throws Exception {
        int year = i(p, "year", 2025);
        String ke = s(p, "ke", "物理类");
        int score = i(p, "score", 0);
        int rank = score2rank(year, ke, score);
        JSONObject o = new JSONObject();
        try { o.put("score", score); o.put("rank", rank); } catch (Exception ignored) {}
        return o;
    }

    private JSONObject filter(Map<String, String> p) throws Exception {
        String ke = s(p, "ke", "物理");
        int score = i(p, "score", 0);
        int rank = i(p, "rank", 0);
        if (rank <= 0) rank = score2rank(i(p, "year", 2025), ke + "类", score);

        StringBuilder where = new StringBuilder("科类=? and coalesce(\"最低位次1\",\"最低位次2\",\"最低位次3\") is not null");
        java.util.List<String> args = new java.util.ArrayList<>();
        args.add(ke);
        String province = p.getOrDefault("province", "");
        if (!province.isEmpty()) { where.append(" and 所在省=?"); args.add(province); }
        String level = p.getOrDefault("level", "");
        if (!level.isEmpty()) { where.append(" and 院校标签 like ?"); args.add("%" + level + "%"); }
        String kind = p.getOrDefault("kind", "");
        if (!kind.isEmpty()) { where.append(" and \"本科/专科\"=?"); args.add(kind); }
        String nature = p.getOrDefault("nature", "");
        if (!nature.isEmpty()) { where.append(" and 公私性质 like ?"); args.add("%" + nature + "%"); }
        String cls = p.getOrDefault("major_class", "");
        if (!cls.isEmpty()) { where.append(" and 专业类 like ?"); args.add("%" + cls + "%"); }
        String cat = p.getOrDefault("category", "");
        if (!cat.isEmpty()) { where.append(" and 门类 like ?"); args.add("%" + cat + "%"); }

        JSONArray rows = q("select 院校名称,所在省,院校标签,类型,公私性质,\"本科/专科\",专业名称,专业组名称,专业组代码," +
                "选科要求,再选要求,计划人数,学费,\"最低分1\",\"最低位次1\",\"最低分2\",\"最低位次2\",\"最低分3\",\"最低位次3\"," +
                "coalesce(\"最低位次1\",\"最低位次2\",\"最低位次3\") refrank from algo_master where " + where,
                args.toArray(new String[0]));

        String subsStr = p.getOrDefault("subs", "");
        java.util.Set<String> mine = new java.util.HashSet<>();
        for (String x : subsStr.split(",")) if (!x.trim().isEmpty()) mine.add(x.trim());

        String gradeFilter = p.getOrDefault("grade", "");
        int limit = i(p, "limit", 800);
        int[] counts = new int[6];
        JSONArray out = new JSONArray();
        JSONObject range = null;

        JSONArray items = new JSONArray();
        for (int idx = 0; idx < rows.length(); idx++) {
            JSONObject r = rows.optJSONObject(idx);
            if (!mine.isEmpty()) {
                String need = r.optString("再选要求", "");
                if (!need.isEmpty()) {
                    boolean ok = true;
                    for (String x : need.split(",")) if (!x.isEmpty() && !mine.contains(x)) { ok = false; break; }
                    if (!ok) continue;
                }
            }
            long ref = l(r, "refrank");
            if (ref <= 0) continue;
            String g = gradeRatio(ref, rank);
            if (g == null) continue;
            int gi = "险冲稳保垫兜".indexOf(g);
            if (gi >= 0) counts[gi]++;
            if (!gradeFilter.isEmpty() && !gradeFilter.equals(g)) continue;
            JSONObject x = new JSONObject();
            x.put("档位", g);
            x.put("概率", admitProb(ref, rank));
            x.put("院校", r.optString("院校名称"));
            x.put("省份", r.optString("所在省"));
            x.put("标签", r.optString("院校标签"));
            x.put("性质", r.optString("公私性质"));
            x.put("层次", r.optString("本科/专科"));
            x.put("专业", r.optString("专业名称"));
            x.put("组", r.optString("专业组名称"));
            x.put("选科", r.optString("选科要求"));
            x.put("计划", r.opt("计划人数"));
            x.put("学费", r.opt("学费"));
            x.put("s25", r.opt("最低分1"));
            x.put("r25", r.opt("最低位次1"));
            x.put("s24", r.opt("最低分2"));
            x.put("r24", r.opt("最低位次2"));
            x.put("s23", r.opt("最低分3"));
            x.put("r23", r.opt("最低位次3"));
            x.put("参考位次", ref);
            x.put("位次差", rank - ref);
            items.put(x);
        }

        // 排序：档位→位次差
        JSONArray sorted = new JSONArray();
        String[] order = {"险", "冲", "稳", "保", "垫", "兜"};
        for (String g : order) {
            for (int k = 0; k < items.length(); k++) {
                JSONObject x = items.optJSONObject(k);
                if (g.equals(x.optString("档位"))) sorted.put(x);
            }
        }
        for (int k = 0; k < sorted.length() && out.length() < limit; k++) out.put(sorted.optJSONObject(k));

        JSONObject countsObj = new JSONObject();
        try {
            countsObj.put("险", counts[0]); countsObj.put("冲", counts[1]); countsObj.put("稳", counts[2]);
            countsObj.put("保", counts[3]); countsObj.put("垫", counts[4]); countsObj.put("兜", counts[5]);
        } catch (Exception ignored) {}

        JSONObject o = new JSONObject();
        try {
            o.put("rank", rank);
            o.put("total", sorted.length());
            o.put("counts", countsObj);
            o.put("items", out);
        } catch (Exception ignored) {}
        return o;
    }

    private JSONObject recommend(Map<String, String> p) throws Exception {
        int rank = i(p, "rank", 0);
        JSONObject f = filter(p);
        JSONArray items = f.optJSONArray("items");
        JSONObject res = new JSONObject();
        String[] order = {"险", "冲", "稳", "保", "垫", "兜"};
        int limit = i(p, "limit", 8);
        for (String g : order) {
            JSONArray top = new JSONArray();
            int count = 0;
            for (int k = 0; items != null && k < items.length(); k++) {
                JSONObject x = items.optJSONObject(k);
                if (!g.equals(x.optString("档位"))) continue;
                count++;
                if (top.length() < limit) top.put(x);
            }
            JSONObject b = new JSONObject();
            try { b.put("count", count); b.put("top", top); res.put(g, b); } catch (Exception ignored) {}
        }
        return res;
    }

    private JSONObject rank(Map<String, String> p) throws Exception {
        int year = i(p, "year", 2025);
        String ke = s(p, "ke", "物理类");
        int score = i(p, "score", 0);
        JSONArray items;
        if (year == 2026) {
            String w = "科类 like ?";
            java.util.List<String> a = new java.util.ArrayList<>();
            a.add("%" + ke + "%");
            if (score > 0) { w += " and 分数<=?"; a.add("" + score); }
            items = q("select 年份 as 源年份, 科类, '' as 批次, '' as \"控制线(分)\", cast(分数 as text) as \"分数(分)\"," +
                    "本段人数 as \"本段人数(人)\", 累计人数 as \"累计人数(人)\", '' as 排名区间 from rank_2026 where " + w +
                    " order by 分数 desc limit 60", a.toArray(new String[0]));
        } else {
            String w = "源年份=? and 科类 like ?";
            java.util.List<String> a = new java.util.ArrayList<>();
            a.add("" + year); a.add("%" + ke + "%");
            if (score > 0) { w += " and 分数_i<=?"; a.add("" + score); }
            items = q("select 源年份,科类,批次,\"控制线(分)\",\"分数(分)\",\"本段人数(人)\",\"累计人数(人)\",排名区间 from clean_rank where " + w +
                    " order by 分数_i desc limit 60", a.toArray(new String[0]));
        }
        JSONObject o = new JSONObject();
        try { o.put("items", items); } catch (Exception ignored) {}
        return o;
    }

    private JSONObject colleges(Map<String, String> p) throws Exception {
        StringBuilder w = new StringBuilder("1=1");
        java.util.List<String> a = new java.util.ArrayList<>();
        String name = p.getOrDefault("name", "");
        if (!name.isEmpty()) { w.append(" and 院校名称 like ?"); a.add("%" + name + "%"); }
        String prov = p.getOrDefault("province", "");
        if (!prov.isEmpty()) { w.append(" and 所在省=?"); a.add(prov); }
        String lv = p.getOrDefault("level", "");
        if (!lv.isEmpty()) { w.append(" and 院校标签 like ?"); a.add("%" + lv + "%"); }
        String kind = p.getOrDefault("kind", "");
        if (!kind.isEmpty()) { w.append(" and \"本科/专科\"=?"); a.add(kind); }
        String nat = p.getOrDefault("nature", "");
        if (!nat.isEmpty()) { w.append(" and 公私性质 like ?"); a.add("%" + nat + "%"); }
        int page = i(p, "page", 1), size = i(p, "size", 30);
        long total = l(q1("select count(*) c from colleges where " + w, a.toArray(new String[0])), "c");
        JSONArray items = q("select 院校名称,所在省,城市,院校标签,类型,公私性质,\"本科/专科\",院校排名 from colleges where " + w +
                " order by 院校名称 limit ? offset ?", concat(a, "" + size, "" + ((page - 1) * size)));
        JSONObject o = new JSONObject();
        try { o.put("total", total); o.put("page", page); o.put("size", size); o.put("items", items); } catch (Exception ignored) {}
        return o;
    }

    private static String[] concat(java.util.List<String> a, String... more) {
        String[] arr = new String[a.size() + more.length];
        for (int i = 0; i < a.size(); i++) arr[i] = a.get(i);
        for (int i = 0; i < more.length; i++) arr[a.size() + i] = more[i];
        return arr;
    }

    private JSONObject collegeDetail(String name) throws Exception {
        JSONObject info = q1("select * from colleges where 院校名称=?", name);
        JSONArray progs = q("select 专业名称, 专业组名称, 选科要求, 计划人数, \"最低分1\",\"最低位次1\",\"最低分2\",\"最低位次2\",\"最低分3\",\"最低位次3\" from algo_master where 院校名称=? limit 300", name);
        JSONObject o = new JSONObject();
        try { o.put("info", info); o.put("programs", progs); o.put("program_total", progs.length()); } catch (Exception ignored) {}
        return o;
    }

    private JSONObject majors(Map<String, String> p) throws Exception {
        StringBuilder w = new StringBuilder("1=1");
        java.util.List<String> a = new java.util.ArrayList<>();
        String name = p.getOrDefault("name", "");
        if (!name.isEmpty()) { w.append(" and 专业名称 like ?"); a.add("%" + name + "%"); }
        String cls = p.getOrDefault("cls", "");
        if (!cls.isEmpty()) { w.append(" and 专业类 like ?"); a.add("%" + cls + "%"); }
        int page = i(p, "page", 1), size = i(p, "size", 30);
        long total = l(q1("select count(*) c from majors where " + w, a.toArray(new String[0])), "c");
        JSONArray items = q("select 专业名称,门类,专业类,软科评级,软科排名,学科评估,专业水平 from majors where " + w +
                " limit ? offset ?", concat(a, "" + size, "" + ((page - 1) * size)));
        JSONObject o = new JSONObject();
        try { o.put("total", total); o.put("page", page); o.put("size", size); o.put("items", items); } catch (Exception ignored) {}
        return o;
    }

    private JSONObject trend(Map<String, String> p) throws Exception {
        String name = p.getOrDefault("name", "");
        JSONArray rows = q("select 专业名称, \"最低分1\" s25,\"最低位次1\" r25,\"最低分2\" s24,\"最低位次2\" r24,\"最低分3\" s23,\"最低位次3\" r23 from algo_master where 院校名称=?", name);
        JSONObject o = new JSONObject();
        try { o.put("name", name); o.put("rows", rows); } catch (Exception ignored) {}
        return o;
    }

    private JSONObject majorDetail(Map<String, String> p) throws Exception {
        String name = p.getOrDefault("name", "");
        JSONObject info = q1("select * from majors where 专业名称=?", name);
        JSONArray schools = q("select 院校名称,所在省,院校标签,\"最低分1\",\"最低位次1\",\"最低分2\",\"最低位次2\",\"最低分3\",\"最低位次3\" from algo_master where 专业名称=? order by coalesce(\"最低位次1\",999999) limit 60", name);
        JSONObject o = new JSONObject();
        try { o.put("info", info); o.put("schools", schools); o.put("school_count", schools.length()); } catch (Exception ignored) {}
        return o;
    }
}
