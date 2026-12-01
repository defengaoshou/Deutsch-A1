# 标准德语音频部署（Azure + Supabase）

1. 在 Azure Portal 创建 Speech 资源，优先选 F0 免费层。获取 Key 及 Region（如 eastus），不要发送给学生或提交到 GitHub。
2. 在 Supabase SQL Editor 执行 `setup/german-tts.sql`。确认 wortstudio-tts 的 public 为 false。
3. 在 Supabase Edge Functions 的 Secrets 中添加 AZURE_SPEECH_KEY 与 AZURE_SPEECH_REGION。
4. 创建名为 german-tts 的 Edge Function，将 `supabase/functions/german-tts/index.ts` 全部复制进编辑器并 Deploy。若使用 CLI，使用 supabase functions deploy german-tts --no-verify-jwt；若使用 Dashboard，关闭该函数的 Verify JWT（legacy）开关（函数本身使用 auth.getUser 校验登录与课程权限）。不要将其他函数的 JWT 设置改动。
5. 学生登录网站，点击任意词汇朗读。测试没有系统德语语音的设备、语法例句、数字连播与听写。手机第一次需要主动点击播放。
6. 后端优先返回已缓存 MP3；新音频消耗 Azure 额度。SQL 设定每月最多 400000 计费预留字符（含保守余量）、每个账号每日 15000 字符及 400 次新生成请求；缓存命中不扣额度。此为应用内部限制，并非云服务账单保证。额度以 Azure 实际统计为准。请同时查看 Supabase 存储及流量用量。
7. 不要在号码练习中填写真实私人电话号码：需要朗读的文字将发送至 Azure。学生账号及登录令牌不发送至 Azure。
