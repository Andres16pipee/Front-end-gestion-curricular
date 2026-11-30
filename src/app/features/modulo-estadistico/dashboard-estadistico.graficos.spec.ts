import { registerLocaleData } from '@angular/common';
import localeEsCO from '@angular/common/locales/es-CO';
import type { TooltipItem } from 'chart.js';

import { COLORS } from '@core/design-system/design-tokens';
import { ESTADOS_APILADOS, graficoProcesos, graficoProgramas } from './dashboard-estadistico.graficos';

describe('Gráficos del módulo estadístico', () => {
  beforeAll(() => registerLocaleData(localeEsCO));

  describe('Solicitudes por programa', () => {
    it('ordena de mayor a menor, en barras horizontales de un solo color', () => {
      const config = graficoProgramas(['Telemática', 'Sistemas', 'Electrónica'], [8, 24, 15], 'es-CO');
      expect(config.data.labels).toEqual(['Sistemas', 'Electrónica', 'Telemática']);
      expect(config.data.datasets[0].data).toEqual([24, 15, 8]);
      expect(config.data.datasets[0].backgroundColor).toBe(COLORS.tertiary);
      expect(config.options!.indexAxis).toBe('y');
    });

    it('el tooltip usa la coma decimal de es-CO y el punto de en-US', () => {
      const contexto = { parsed: { x: 3, y: 0 }, dataset: { data: [3, 5] } } as unknown as TooltipItem<'bar'>;
      const etiqueta = (locale: string) =>
        graficoProgramas(['A', 'B'], [3, 5], locale).options!.plugins!.tooltip!.callbacks!.label!;
      expect(etiqueta('es-CO').call(null as never, contexto)).toBe('3 solicitudes (37,5 %)');
      expect(etiqueta('en-US').call(null as never, contexto)).toBe('3 solicitudes (37.5 %)');
    });
  });

  describe('Solicitudes por proceso', () => {
    const procesos = [
      { nombre: 'Cursos de Verano', aprobadas: 10, enviadas: 3, enProceso: 2, rechazadas: 1 },
      { nombre: 'Paz y Salvo', aprobadas: 4, enviadas: 0, enProceso: 6, rechazadas: 2 },
    ];

    it('apila un segmento por estado, en el orden validado y con los colores de los indicadores', () => {
      const config = graficoProcesos(procesos, 'es-CO');
      expect(config.data.labels).toEqual(['Cursos de Verano', 'Paz y Salvo']);
      expect(config.data.datasets.map((d) => d.label)).toEqual(['Aprobadas', 'Enviadas', 'En proceso', 'Rechazadas']);
      expect(config.data.datasets.map((d) => d.backgroundColor)).toEqual(ESTADOS_APILADOS.map((e) => e.color));
      expect(config.data.datasets[2].data).toEqual([2, 6]);
      expect(config.options!.scales!['x']!.stacked).toBeTrue();
    });

    it('el tooltip da la cantidad y su parte del proceso', () => {
      const etiqueta = graficoProcesos(procesos, 'es-CO').options!.plugins!.tooltip!.callbacks!.label!;
      const contexto = {
        dataIndex: 1,
        parsed: { x: 6, y: 1 },
        dataset: { label: 'En proceso' },
      } as unknown as TooltipItem<'bar'>;
      expect(etiqueta.call(null as never, contexto)).toBe('En proceso: 6 (50 %)');
    });
  });
});
