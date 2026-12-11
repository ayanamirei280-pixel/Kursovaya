// Отдельный PostgreSQL только для этого проекта: свой каталог данных и порт 5433.
// node scripts/db.mjs init | start | stop | status
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, appendFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const PORT = 5433
// вне папки проекта (синхронизация OneDrive повредила бы файлы базы) и вне AppData
// (приложения из Microsoft Store перенаправляют AppData в своё личное хранилище)
const root = join(homedir(), '.fragline')
const data = join(root, 'pgdata')
const envFile = new URL('../server/.env', import.meta.url)

function binary(name) {
  const exe = process.platform === 'win32' ? `${name}.exe` : name
  if (process.env.PG_BIN) return join(process.env.PG_BIN, exe)
  const base = 'C:\\Program Files\\PostgreSQL'
  const versions = existsSync(base) ? readdirSync(base).sort((a, b) => b - a) : []
  const found = versions.map((v) => join(base, v, 'bin', exe)).find(existsSync)
  return found ?? exe
}

function run(name, args, stdio = 'inherit') {
  // windowsHide + ignore: сервер получает свою скрытую консоль и не падает, когда закрывают терминал
  const result = spawnSync(binary(name), args, { stdio, windowsHide: stdio === 'ignore' })
  if (result.error) throw new Error(`Не найден ${name}. Укажите папку bin PostgreSQL в переменной PG_BIN.`)
  return result.status
}

const initialized = () => existsSync(join(data, 'PG_VERSION'))
const running = () => run('pg_ctl', ['status', '-D', data], 'ignore') === 0

function start() {
  if (running()) return console.log(`База уже запущена (порт ${PORT}).`)
  // stdio: ignore — иначе сервер удерживает консоль и команда не завершается
  const status = run('pg_ctl', ['start', '-w', '-D', data, '-l', join(root, 'postgres.log')], 'ignore')
  if (status !== 0) throw new Error(`База не запустилась, смотрите ${join(root, 'postgres.log')}`)
  console.log(`База запущена (порт ${PORT}).`)
}

function init() {
  if (initialized()) return console.log(`База уже создана: ${data}`)
  const current = existsSync(envFile) ? readFileSync(envFile, 'utf8') : null
  if (current && !current.includes(':PASSWORD@')) {
    throw new Error('В server/.env уже настроено своё подключение — не изменяю. Удалите файл, чтобы создать локальную базу.')
  }

  mkdirSync(root, { recursive: true })
  const password = randomBytes(18).toString('hex')
  const passwordFile = join(root, 'pw.tmp')
  writeFileSync(passwordFile, password)
  try {
    const status = run('initdb', [
      '-D', data, '-U', 'postgres', `--pwfile=${passwordFile}`, '-A', 'scram-sha-256', '-E', 'UTF8',
      // builtin C.UTF-8: поиск без учёта регистра работает и для кириллицы
      '--locale=C', '--locale-provider=builtin', '--builtin-locale=C.UTF-8',
    ])
    if (status !== 0) throw new Error('initdb завершился с ошибкой (нужен PostgreSQL 17 или новее)')
  } finally {
    unlinkSync(passwordFile)
  }
  appendFileSync(join(data, 'postgresql.conf'), `\nport = ${PORT}\nlisten_addresses = '127.0.0.1'\n`)

  const template = current ?? readFileSync(new URL('../server/.env.example', import.meta.url), 'utf8')
  const url = `DATABASE_URL="postgresql://postgres:${password}@127.0.0.1:${PORT}/fragline"`
  writeFileSync(
    envFile,
    template.replace(/^# Замените PASSWORD.*\r?\n/m, '# Локальная база проекта (npm run db:start)\n')
      .replace(/^DATABASE_URL=.*$/m, url)
      .replace('change-me-jwt-secret', randomBytes(32).toString('hex')),
  )
  console.log(`База создана: ${data}. Подключение записано в server/.env.`)
}

const command = process.argv[2]
const ifExists = process.argv.includes('--if-exists')

try {
  if (command === 'init') {
    init()
    start()
  } else if (!initialized()) {
    if (!ifExists) throw new Error('Локальная база ещё не создана: npm run db:init')
  } else if (command === 'start') {
    start()
  } else if (command === 'stop') {
    if (running()) run('pg_ctl', ['stop', '-w', '-m', 'fast', '-D', data])
    else console.log('База не запущена.')
  } else if (command === 'status') {
    console.log(`${running() ? 'Запущена' : 'Остановлена'} · порт ${PORT} · ${data}`)
  } else {
    throw new Error('Команда: init | start | stop | status')
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
