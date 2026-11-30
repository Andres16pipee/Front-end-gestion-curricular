import { formatNumber } from '@angular/common';
import type { ChartConfiguration, TooltipItem } from 'chart.js';
import { EstadisticasPorPeriodoMejoradasResponse } from '@features/modulo-estadistico/models/mejoradas.model';
import { COLORS, conAlfa } from '@core/design-system/design-tokens';

/** Configuraciones de Chart.js del dashboard estadístico. Sin animaciones, por rendimiento. */

/** Tooltip con el azul oscuro institucional, como `mat-tooltip`. */
const TOOLTIP = {
  backgroundColor: COLORS.primaryDark,
  titleColor: COLORS.white,
  bodyColor: COLORS.white,
  borderColor: COLORS.white,
  borderWidth: 1,
};

/** Parte de `valor` sobre la suma de `datos`, con un decimal y el separador del locale ("39,3" en es-CO). */
function porcentaje(valor: number, datos: number[], locale: string): string {
  const total = datos.reduce((a, b) => a + b, 0);
  return formatNumber(total > 0 ? (valor / total) * 100 : 0, locale, '1.1-1');
}

/** Solicitudes y aprobadas por mes. */
export function graficoTendencia(datos: EstadisticasPorPeriodoMejoradasResponse): ChartConfiguration<'line'> {
  let meses: string[];
  let solicitudes: number[];
  let aprobadas: number[];

  if (datos.mesesOrdenados?.length) {
    meses = datos.mesesOrdenados.map((m) => m.mes || '');
    solicitudes = datos.mesesOrdenados.map((m) => m.total || 0);
    aprobadas = datos.mesesOrdenados.map((m) => m.aprobadas || 0);
  } else {
    meses = datos.todosLosMeses?.length ? datos.todosLosMeses : Object.keys(datos.porMes);
    solicitudes = meses.map((mes) => datos.porMes[mes]?.total || 0);
    aprobadas = meses.map((mes) => datos.porMes[mes]?.aprobadas || 0);
  }

  const serie = (label: string, data: number[], color: string) => ({
    label,
    data,
    borderColor: color,
    backgroundColor: conAlfa(color, 0.1),
    tension: 0.4,
    fill: true,
    pointBackgroundColor: color,
    pointBorderColor: COLORS.white,
    pointBorderWidth: 2,
    pointRadius: 6,
  });

  return {
    type: 'line',
    data: {
      labels: meses,
      datasets: [serie('Solicitudes', solicitudes, COLORS.primary), serie('Aprobadas', aprobadas, COLORS.success)],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'top', labels: { usePointStyle: true, padding: 20 } },
        tooltip: { mode: 'index', intersect: false, ...TOOLTIP },
      },
      scales: {
        x: { grid: { display: false } },
        y: { beginAtZero: true, grid: { color: 'rgba(0, 0, 0, 0.1)' } },
      },
      interaction: { mode: 'nearest', axis: 'x', intersect: false },
      animation: { duration: 0, easing: 'linear' },
    },
  };
}

/** Rejilla tenue: los datos mandan, la rejilla solo orienta. */
const REJILLA = { color: 'rgba(0, 0, 0, 0.08)' };

/**
 * Solicitudes por programa: barras horizontales de un solo color, de mayor a menor, para que los nombres largos se
 * lean completos. Los programas son una categoría, no un estado: van en el primario (guía de UI). `locale` formatea el
 * porcentaje del tooltip.
 */
export function graficoProgramas(programas: string[], valores: number[], locale: string): ChartConfiguration<'bar'> {
  const filas = programas.map((p, i) => ({ p, v: valores[i] ?? 0 })).sort((a, b) => b.v - a.v);
  return {
    type: 'bar',
    data: {
      labels: filas.map((f) => f.p),
      datasets: [
        {
          label: 'Solicitudes',
          data: filas.map((f) => f.v),
          backgroundColor: COLORS.primary,
          hoverBackgroundColor: COLORS.primaryLight,
          borderRadius: 4,
          borderSkipped: 'start',
          maxBarThickness: 28,
        },
      ],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          ...TOOLTIP,
          callbacks: {
            label: (context: TooltipItem<'bar'>) => {
              const valor = context.parsed?.x || 0;
              return `${valor} solicitudes (${porcentaje(valor, context.dataset.data as number[], locale)} %)`;
            },
          },
        },
      },
      scales: {
        x: { beginAtZero: true, grid: REJILLA, ticks: { precision: 0 } },
        y: { grid: { display: false } },
      },
      animation: { duration: 0, easing: 'linear' },
    },
  };
}

/** Solicitudes de un proceso por estado, como las arma EstadisticasPorProcesoComponent. */
export interface FilaProceso {
  nombre: string;
  aprobadas: number;
  enviadas: number;
  enProceso: number;
  rechazadas: number;
}

/**
 * Estados en el orden en que se apilan y su color, según la guía de UI: verde = aprobado, naranja = rechazado,
 * terciario = enviado (información) y el tono claro del primario = en proceso (en revisión, no es un error). Es el
 * orden que pasa la prueba de daltonismo (verde y naranja no quedan juntos); son los colores de los indicadores.
 */
export const ESTADOS_APILADOS: readonly {
  clave: keyof Omit<FilaProceso, 'nombre'>;
  etiqueta: string;
  color: string;
}[] = [
  { clave: 'aprobadas', etiqueta: 'Aprobadas', color: COLORS.success },
  { clave: 'enviadas', etiqueta: 'Enviadas', color: COLORS.tertiary },
  { clave: 'enProceso', etiqueta: 'En proceso', color: COLORS.primaryTint },
  { clave: 'rechazadas', etiqueta: 'Rechazadas', color: COLORS.error },
];

/**
 * Solicitudes por proceso en barras horizontales apiladas por estado: el largo compara el volumen de cada proceso y
 * los segmentos, cómo se resolvió. Los segmentos van separados por 2 px del fondo para no depender solo del color.
 */
export function graficoProcesos(procesos: FilaProceso[], locale: string): ChartConfiguration<'bar'> {
  return {
    type: 'bar',
    data: {
      labels: procesos.map((p) => p.nombre),
      datasets: ESTADOS_APILADOS.map((estado) => ({
        label: estado.etiqueta,
        data: procesos.map((p) => p[estado.clave]),
        backgroundColor: estado.color,
        borderColor: COLORS.white,
        borderWidth: { right: 2 },
        borderSkipped: false,
        maxBarThickness: 32,
      })),
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'top', align: 'start', labels: { usePointStyle: true, pointStyle: 'rectRounded' } },
        tooltip: {
          ...TOOLTIP,
          callbacks: {
            label: (context: TooltipItem<'bar'>) => {
              const fila = procesos[context.dataIndex];
              const total = ESTADOS_APILADOS.reduce((s, e) => s + fila[e.clave], 0);
              const valor = context.parsed?.x || 0;
              const parte = formatNumber(total > 0 ? (valor / total) * 100 : 0, locale, '1.0-1');
              return `${context.dataset.label}: ${valor} (${parte} %)`;
            },
          },
        },
      },
      scales: {
        x: { stacked: true, beginAtZero: true, grid: REJILLA, ticks: { precision: 0 } },
        y: { stacked: true, grid: { display: false } },
      },
      animation: { duration: 0, easing: 'linear' },
    },
  };
}
