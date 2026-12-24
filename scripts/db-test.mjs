#!/usr/bin/env node
/**
 * Executa os testes de RLS (supabase/tests/rls/*.sql) no projeto Supabase DEV, sem Docker.
 *
 * Cada arquivo é um bloco DO que termina com um erro proposital contendo o relatório TAP:
 * o erro garante rollback (nenhum dado de teste permanece no banco).
 *
 * Segurança: recusa rodar se o projeto vinculado (supabase/.temp/project-ref) não for o DEV.
 */
import { execSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const DEV_PROJECT_REF = 'yxtaofqfhmjnesakocqr'
const TESTS_DIR = 'supabase/tests/rls'

function fail(message) {
  console.error(`\n✖ ${message}`)
  process.exit(1)
}

let linkedRef = ''
try {
  linkedRef = readFileSync('supabase/.temp/project-ref', 'utf8').trim()
} catch {
  fail('Nenhum projeto vinculado. Rode: npx supabase link --project-ref ' + DEV_PROJECT_REF)
}
if (linkedRef !== DEV_PROJECT_REF) {
  fail(
    `Projeto vinculado é "${linkedRef}", não o DEV (${DEV_PROJECT_REF}). ` +
      'Os testes só rodam no DEV. Rode: npx supabase link --project-ref ' +
      DEV_PROJECT_REF,
  )
}

const files = readdirSync(TESTS_DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort()
if (files.length === 0) fail(`Nenhum teste em ${TESTS_DIR}`)

let failedFiles = 0

for (const file of files) {
  const path = join(TESTS_DIR, file)
  console.log(`\n▶ ${file}`)

  let output = ''
  try {
    // Caminho vem de readdirSync (controlado); aspas protegem espaços.
    output = execSync(`npx supabase db query --remote --yes -f "${path}"`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  } catch (error) {
    // Esperado: o bloco termina com erro proposital.
    output = `${error.stdout ?? ''}\n${error.stderr ?? ''}`
  }

  // A mensagem vem dentro de JSON com escapes; normaliza quebras de linha.
  const normalized = output.replace(/\\\\n/g, '\n').replace(/\\n/g, '\n')
  const match = normalized.match(/TAP-BEGIN\n([\s\S]*?)\nTAP-END/)
  if (!match) {
    console.error(output)
    console.error('  ✖ Não foi possível ler o relatório TAP (erro de SQL antes das verificações?).')
    failedFiles++
    continue
  }

  const report = match[1]
  const planned = Number(report.match(/^1\.\.(\d+)$/m)?.[1] ?? NaN)
  const passed = Number(report.match(/^TAP-OK (\d+)$/m)?.[1] ?? NaN)
  const failureLines = report.split('\n').filter((l) => /^(not ok|#)/.test(l))

  for (const line of failureLines) console.log(`  ${line.startsWith('not ok') ? '✖' : ' '} ${line}`)

  if (passed !== planned || failureLines.some((l) => l.startsWith('not ok'))) {
    console.log(`  ✖ ${passed}/${planned} passaram`)
    failedFiles++
  } else {
    console.log(`  ✔ ${passed}/${planned} passaram`)
  }
}

if (failedFiles > 0) fail(`${failedFiles} arquivo(s) de teste falharam.`)
console.log('\n✔ Todos os testes de RLS passaram (nenhum dado foi gravado: rollback garantido).')
