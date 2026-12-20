/*
 * `npm run probe` 的入口：直接加载 dist/vendor/kugou-api.cjs 探测上游各操作。
 * 真正的逻辑与输出在 scripts/vendor-smoke.cjs；这是实时请求，会生成匿名设备 cookie，
 * 不会登录或读取任何账号。运行前请先 npm run build。
 */
await import('./vendor-smoke.cjs');
