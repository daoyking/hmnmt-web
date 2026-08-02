#!/usr/bin/env bash
# 湖北鸿萌新材料网站 —— 一键启动（生产模式）
# 前置：Node.js >= 22，且 backend/、admin/、frontend/ 下均已 npm install 并 build
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
PID_FILE=/tmp/hmnmt.pid
: > "$PID_FILE"

if ! command -v node >/dev/null 2>&1; then
  echo "❌ 未找到 node，请先安装 Node.js 22+"; exit 1
fi

echo ">>> 启动后端服务 (端口 3001) ..."
cd "$ROOT/backend"
node --experimental-sqlite server.js > /tmp/hmnmt_backend.log 2>&1 &
echo $! >> "$PID_FILE"

# 等待服务就绪
for i in $(seq 1 20); do
  if curl -s http://localhost:3001/api/health >/dev/null 2>&1; then break; fi
  sleep 0.5
done

echo "✅ 启动完成！"
echo ""
echo "   官网首页:  http://localhost:3001/"
echo "   管理后台:  http://localhost:3001/admin   (默认账号: admin / 密码: admin123456)"
echo ""
echo "停止服务:  kill \$(cat $PID_FILE | tr '\n' ' ')"
