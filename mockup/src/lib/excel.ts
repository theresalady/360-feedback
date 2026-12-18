/**
 * Excel / CSV helpers built on SheetJS. The library is loaded on demand so
 * it stays out of the initial bundle.
 */
export type SheetRow = Record<string, string | number | null>

export async function exportWorkbook(filename: string, sheets: Array<{ name: string; rows: SheetRow[] }>) {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  for (const sheet of sheets) {
    const ws = XLSX.utils.json_to_sheet(sheet.rows.length ? sheet.rows : [{ Info: 'No data' }])
    const keys = Object.keys(sheet.rows[0] ?? { Info: '' })
    ws['!cols'] = keys.map((k) => ({
      wch: Math.min(60, Math.max(k.length, ...sheet.rows.slice(0, 200).map((r) => String(r[k] ?? '').length)) + 2),
    }))
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31))
  }
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`)
}

export async function exportCsv(filename: string, rows: SheetRow[]) {
  const XLSX = await import('xlsx')
  const csv = XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(rows))
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

/** Reads the preferred sheet when present, or the first sheet otherwise. */
export async function readSpreadsheet(file: File, preferredSheet?: string): Promise<Array<Record<string, unknown>>> {
  const XLSX = await import('xlsx')
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
  const sheetName = wb.SheetNames.find((name) => name === preferredSheet) ?? wb.SheetNames[0]
  const sheet = wb.Sheets[sheetName]
  if (!sheet) return []
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' })
}
