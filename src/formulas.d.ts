import type {Column} from './core.js';
export type FormulaErrorCode = 'SYNTAX' | 'REFERENCE' | 'CYCLE' | 'VALUE' | 'ARITHMETIC';
export class FormulaError extends Error {
  code: FormulaErrorCode;
  columnId?: string;
  constructor(message: string, options?: {code?: FormulaErrorCode; columnId?: string});
}
export interface FormulaEvaluator<T> {
  /** Returns only calculated columns. Row inputs are never mutated. */
  evaluate(row: T): Record<string, number>;
  /** Evaluates only dependencies needed by the requested calculated cell. */
  evaluateCell(row: T, columnId: string): number;
  readonly calculatedColumnIds: string[];
}
/** Numeric literals/references, + - * / %, parentheses; SUM AVG MIN MAX ABS ROUND. */
export function createFormulaEvaluator<T>(columns: readonly Column<T>[], options?: {formulas?: Record<string, string>}): FormulaEvaluator<T>;
