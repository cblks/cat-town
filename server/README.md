# 猫猫小镇服务端

公开的猫咪、相册和留言保存在服务端。照片保存的是处理后的 JPEG，建议主人另外保留原图。手机上的收藏、昵称、设备管理凭证以及最近看过的照片缓存由前端管理。

## 存储及运行

- 正式域名使用 Netlify Blobs 的站点级存储 cat-town-v1。沿用同一站点更新代码时会保留数据。场景不同的预览部署（以双连字符区分的 Netlify 预览域名）按部署隔离。请向朋友分享正式域名。
- 在项目根目录运行 npm start 即可用浏览器访问 http://127.0.0.1:4173/ 。本地预览把数据写在 .local/，与线上互相独立。可用 PORT 和 CAT_TOWN_DATA_DIR 自定义端口与目录。每个目录只运行一个预览进程。不要公开 .local/、不要将它放到 dist/。
- 运行 node --test test/backend.test.mjs 检查功能。测试使用系统临时目录和本机的 Netlify Blobs 模拟服务，不连接云端。
- 私有的 town 条目包含小镇资料、管理密码的加盐 scrypt 摘要、管理凭证摘要、举报与投喂去重记录。每次写入均检查最新 ETag，冲突时用新版本重新确认授权并重试。单独的 limits 条目只保留限流计数与加盐标识，按固定时间窗口轮换。照片通过 photos/ 下的随机标识关联，长边最多 1600 像素，另有长边 480 像素的缩略图。较小图片直接复用。
- 公开接口只返回允许展示的字段，图片读取前也要核对当前引用。先上传图片再写入资料，删除时先移除引用，再清理文件。头像和首张照片共享原始记录，删除其中一处不会删除另一处仍展示的文件。网络超时或清理失败时可能有未引用的文件留在存储中，公开接口无法读取这些文件。已经下载或另存的副本无法远程撤回。

## 管理举报

若要启用管理员审核，在 Netlify 站点的环境变量中为 Functions 设置 CAT_TOWN_ADMIN，使用独立、随机且至少 20 字符的口令，按平台要求重新部署。不要写在前端、网址、聊天或提交记录里。正式站点仅通过 HTTPS 发送。未配置时，举报可提交，后台操作默认拒绝。网站管理员与每只猫咪的管理密码相互独立。

举报仅进入审核箱，无自动通知或自动下架，需定期查看。单独移除首张照片仍会保留当前头像。若头像本身违规，请同时处理相应小窝。清理小窝会连带删除该猫的照片、留言、投喂与相关举报，操作前请核对对象。更换管理员口令不会让普通用户的凭证失效。

## 接口说明

统一路径为 /.netlify/functions/town。GET 返回公开的 cats 和 posts，带 image 查询参数时仅返回公开照片的 JPEG 像素。POST 使用 JSON，提交 action 和下列字段。成功返回 ok 及必要的结果字段，失败返回非 2xx 状态和中文 error。需要管理权限时只发送对应小窝的 token。除创建、找回及改密外，无需再次传密码。

| action         | 请求字段                                                       | 结果或注意事项                                          |
| -------------- | -------------------------------------------------------------- | ------------------------------------------------------- |
| createCat      | name、password、avatar，可选 birthday、breed、tags、bio、theme | 返回 catId、postId、token，头像会同时发布到相册         |
| login          | catId、password                                                | 返回 token，保留最近 12 次登录或创建的有效凭证          |
| changePassword | catId、token、password、newPassword                            | 撤销所有旧凭证，返回新 token                            |
| editCat        | catId、token 以及要修改的资料                                  | 未传字段保留，主题可为 cream、forest、peach、sky        |
| deleteCat      | catId、token 或 adminKey                                       | 删除整个小窝                                            |
| addPost        | catId、token、image，可选 title、date、text、album             | 返回 postId                                             |
| editPost       | postId、token 以及要修改的文字、日期、相册字段                 | 不修改图片                                              |
| deletePost     | postId、token 或 adminKey                                      | 删除照片及其留言                                        |
| comment        | postId、nick、text                                             | 返回 commentId                                          |
| deleteComment  | postId、commentId、token 或 adminKey                           | 主人或站点管理员可删除                                  |
| fish           | postId、visitor                                                | 每个浏览器的 UUID v4 每张图计一次，返回 fish 和 already |
| report         | reason，以及 catId 或 postId，可附带 commentId                 | 私密举报                                                |
| getReports     | adminKey                                                       | 返回 reports                                            |
| dismissReport  | adminKey、reportId                                             | 移除举报记录，保留内容                                  |

个人管理密码长度 6 至 64 个字符，请单独妥善保存。若同时遗失密码和浏览器凭证，未提供邮箱找回。图片输入为 JPEG 的 Base64 数据 URL，最多 1.5 MiB。服务端只保留重编码后的像素，不保存 GPS、设备信息、原始文件名或 EXIF。日期使用 YYYY-MM-DD 或空字符串。

## 容量与费用

这套实现适合小型朋友圈。每个 IP 每个 UTC 日可入驻 12 次、上传 100 次（含头像）；全站每日最多入驻 60 次、上传 350 次。每个 IP 每 10 分钟最多 180 次写操作，其中登录或改密不超过 15 次，留言 30 次，举报 12 次，管理员请求 25 次。失败也可能占用次数。同一只猫每 10 分钟最多 25 次密码尝试。全站每 10 分钟最多 1000 次写请求。每张照片最多 300 条留言和 2000 次独立投喂。浏览器清理后可以重新投喂，昵称也不唯一。

所有小镇元数据按一份版本管理，上限 350 万字节，不含图片文件，过满时要整理，扩展时再拆分存储。举报箱最多存放 300 条待处理记录。这些限制有助于控制写入量，不能保证托管费用或服务可用性。公开访问、图片传输、函数和部署也可能计入 Netlify 额度。请定期查看团队用量和站点配额，保留原图与必要备份。
