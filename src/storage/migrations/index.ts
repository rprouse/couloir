import sql1 from './1.sql?raw'
import sql2 from './2.sql?raw'
import sql3 from './3.sql?raw'
import sql4 from './4.sql?raw'
import sql5 from './5.sql?raw'
import sql6 from './6.sql?raw'
import sql7 from './7.sql?raw'
import sql8 from './8.sql?raw'

export const SCHEMA_VERSION = 8

export interface Migration {
  version: number
  sql: string
}

export const MIGRATIONS: readonly Migration[] = [
  { version: 1, sql: sql1 },
  { version: 2, sql: sql2 },
  { version: 3, sql: sql3 },
  { version: 4, sql: sql4 },
  { version: 5, sql: sql5 },
  { version: 6, sql: sql6 },
  { version: 7, sql: sql7 },
  { version: 8, sql: sql8 },
]
