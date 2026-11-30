import type { ChartConfiguration, TooltipItem } from 'chart.js';
import { DemandaPorPeriodo, TendenciaTemporal } from '@features/modulo-estadistico/models/cursos-verano.model';
import { COLORS, conAlfa } from '@core/design-system/design-tokens';

/** Configuraciones de Chart.js del panel de cursos de verano. */

const TOOLTIP = {
  backgroundColor: COLORS.primaryDark,
  titleColor: COLORS.white,
  bodyColor: COLORS.white,
};

const REJILLA = { color: 'rgba(0, 0, 0, 0.08)' };

export const ETIQUETA_PROXIMO = 'Próximo (estimado)';

/**
 * Solicitudes de cada periodo y, si el backend proyectó, la del siguiente. La estimada va en el mismo tono pero
 * clara y con borde, y su etiqueta lo dice: no depende solo del color.
 */
export function graficoPeriodos(
  periodos: DemandaPorPeriodo[],
  estimada: number | null | undefined
): ChartConfiguration<'bar'> {
  const hayEstimacion = estimada !== null && estimada !== undefined;
  const etiquetas = [...periodos.map((p) => p.periodo), ...(hayEstimacion ? [ETIQUETA_PROXIMO] : [])];
  const valores = [...periodos.map((p) => p.solicitudes), ...(hayEstimacion ? [estimada] : [])];
  const esEstimada = (i: number) => hayEstimacion && i === valores.length - 1;
  return {
    type: 'bar',
    data: {
      labels: etiquetas,
      datasets: [
        {
          label: 'Solicitudes',
          data: valores,
          backgroundColor: valores.map((_, i) => (esEstimada(i) ? conAlfa(COLORS.tertiary, 0.25) : COLORS.tertiary)),
          borderColor: COLORS.tertiary,
          borderWidth: valores.map((_, i) => (esEstimada(i) ? 2 : 0)),
          borderRadius: 4,
          borderSkipped: 'start',
          maxBarThickness: 48,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          ...TOOLTIP,
          callbacks: {
            label: (c: TooltipItem<'bar'>) =>
              `${c.parsed?.y ?? 0} solicitudes${esEstimada(c.dataIndex) ? ' (estimadas)' : ''}`,
          },
        },
      },
      scales: {
        x: { grid: { display: false } },
        y: { beginAtZero: true, grid: REJILLA, ticks: { precision: 0 } },
      },
      animation: { duration: 0 },
    },
  };
}

/** Solicitudes de cada mes (cuándo se concentra la demanda dentro del periodo). */
export function graficoMeses(meses: TendenciaTemporal[]): ChartConfiguration<'line'> {
  return {
    type: 'line',
    data: {
      labels: meses.map((t) => t.mes),
      datasets: [
        {
          label: 'Solicitudes',
          data: meses.map((t) => t.solicitudes),
          borderColor: COLORS.tertiary,
          backgroundColor: conAlfa(COLORS.tertiary, 0.1),
          borderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
          fill: true,
          tension: 0.1,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false }, tooltip: { ...TOOLTIP } },
      scales: {
        x: { grid: { display: false } },
        y: { beginAtZero: true, grid: REJILLA, ticks: { precision: 0 } },
      },
      animation: { duration: 0 },
    },
  };
}
