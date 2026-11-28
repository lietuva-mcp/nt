import { ToolError } from '#errors/tool-error'

/** An id the open data lists no building or land plot under: a typo, or one of the other kind's ids. */
export class UnknownIdError extends ToolError {
  override name = 'UnknownIdError'
  constructor(kind: string, id: string) {
    super(`the register's open data has no ${kind} with id ${id}`)
  }
}
