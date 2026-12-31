interface SparklineProps {
  values: number[];
  color: string;
  width?: number;
  height?: number;
  max?: number;
  responsive?: boolean;
}

export function Sparkline({
  values,
  color,
  width = 52,
  height = 20,
  max = 100,
  responsive = false,
}: SparklineProps) {
  if (values.length < 2) return null;
  const safeMax = Math.max(max, ...values, 1);
  const stepX = width / (values.length - 1);

  const pts = values.map((v, i) => {
    const x = i * stepX;
    const clamped = Math.max(0, Math.min(safeMax, v));
    const y = height - 1.5 - (clamped / safeMax) * (height - 3);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const linePath = `M ${pts.join(' L ')}`;
  const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;

  return (
    <svg
      width={responsive ? undefined : width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio={responsive ? 'none' : undefined}
      className={responsive ? 'block w-full overflow-visible' : 'shrink-0 overflow-visible'}
      aria-hidden="true"
    >
      <path d={areaPath} fill={color} fillOpacity="0.16" />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth="1.4"
        vectorEffect={responsive ? 'non-scaling-stroke' : undefined}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
