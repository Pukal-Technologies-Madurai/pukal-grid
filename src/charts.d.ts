import type {ReactElement} from 'react';

export function downsample(values: readonly number[], maxPoints?: number): number[];
export interface SparklineProps {
  values: readonly number[];
  width?: number;
  height?: number;
  color?: string;
  label?: string;
  maxPoints?: number;
}
export function Sparkline(props: SparklineProps): ReactElement;

export interface ChartDatum {
  x?: number | string;
  y: number | null;
  label?: string;
}
export interface ChartProps {
  type?: 'line' | 'bar' | 'scatter' | 'pie';
  data: readonly ChartDatum[];
  width?: number;
  height?: number;
  maxPoints?: number;
  label?: string;
  colors?: readonly string[];
  onDatumClick?: (datum: ChartDatum, index: number) => void;
}
export function Chart(props: ChartProps): ReactElement;
export function aggregateChartData<T>(rows: Iterable<T>, options: {
  category: (row: T) => unknown;
  value: (row: T) => unknown;
  operation?: 'sum' | 'mean' | 'min' | 'max' | 'count';
  maxGroups?: number;
}): {x: string; label: string; y: number}[];
