import { CursosVeranoResponse } from '@features/modulo-estadistico/models/cursos-verano.model';
import {
  demandaPorMateria,
  demandaPorPrograma,
  etiquetaTendencia,
  historial,
  iconoTendencia,
  mesDeMayorDemanda,
  proyeccionTotal,
} from './cursos-verano.datos';

function respuesta(cambios: Partial<CursosVeranoResponse> = {}): CursosVeranoResponse {
  return {
    fechaConsulta: '2026-11-30',
    descripcion: '',
    resumen: { totalSolicitudes: 20, materiasUnicas: 2, programasParticipantes: 2, tasaAprobacion: 50 },
    topMaterias: [
      { nombre: 'Cálculo I', solicitudes: 12, porcentaje: 60 },
      { nombre: 'Física I', solicitudes: 8, porcentaje: 40 },
    ],
    analisisPorPrograma: [
      { nombre: 'Ingeniería de Sistemas', solicitudes: 15, porcentaje: 75 },
      { nombre: 'Ingeniería Electrónica', solicitudes: 5, porcentaje: 25 },
    ],
    tendenciasTemporales: [
      { mes: 'Mayo', solicitudes: 4, porcentaje: 20 },
      { mes: 'Junio', solicitudes: 16, porcentaje: 80 },
      { mes: 'Julio', solicitudes: 0, porcentaje: 0 },
    ],
    estadosSolicitudes: { APROBADA: 10, ENVIADA: 5, EN_PROCESO: 3, RECHAZADA: 2 },
    recomendaciones: [],
    predicciones: {
      demandaEstimadaProximoPeriodo: 25,
      materiasConTendenciaCreciente: [
        {
          nombre: 'cálculo i',
          demandaActual: 12,
          demandaEstimada: 16,
          tendencia: 'CRECIENTE',
          variacion: 4,
          porcentajeVariacion: 33,
        },
      ],
      materiasConTendenciaDecreciente: [],
      materiasEstables: [],
      programasConTendenciaCreciente: [],
      programasConTendenciaDecreciente: [],
      todasLasPrediccionesPorPrograma: [
        {
          nombre: 'Ingeniería de Sistemas',
          demandaActual: 15,
          demandaEstimada: 14,
          tendencia: 'ESTABLE',
          variacion: -1,
          porcentajeVariacion: -7,
        },
      ],
      prediccionesTemporales: { mesPico: 'Junio', demandaActualMesPico: 16 },
      periodoBase: '2025-2',
      historialPorPeriodo: [
        { periodo: '2024-2', solicitudes: 15 },
        { periodo: '2025-2', solicitudes: 20 },
      ],
      confiabilidad: 'BAJA',
      fechaPrediccion: '2026-11-30',
    },
    ...cambios,
  };
}

describe('cursos-verano.datos', () => {
  it('une cada materia con su proyección sin importar mayúsculas', () => {
    const filas = demandaPorMateria(respuesta());
    expect(filas[0]).toEqual({
      nombre: 'Cálculo I',
      solicitudes: 12,
      porcentaje: 60,
      actual: 12,
      estimada: 16,
      variacion: 4,
      tendencia: 'CRECIENTE',
    });
  });

  it('deja la proyección vacía cuando el backend no la calculó', () => {
    const fisica = demandaPorMateria(respuesta())[1];
    expect(fisica.estimada).toBeNull();
    expect(fisica.tendencia).toBeNull();
  });

  it('une cada programa con su proyección', () => {
    const filas = demandaPorPrograma(respuesta());
    expect(filas.map((f) => f.tendencia)).toEqual(['ESTABLE', null]);
    expect(filas[0].variacion).toBe(-1);
  });

  it('devuelve listas vacías sin datos', () => {
    expect(demandaPorMateria(null)).toEqual([]);
    expect(demandaPorPrograma(null)).toEqual([]);
  });

  it('compara la demanda estimada con la del periodo base, no con el total filtrado', () => {
    expect(proyeccionTotal(respuesta())).toEqual({
      actual: 20,
      estimada: 25,
      porcentajeVariacion: 25,
      periodoBase: '2025-2',
      confiabilidad: 'BAJA',
    });
    expect(historial(respuesta()).map((h) => h.periodo)).toEqual(['2024-2', '2025-2']);
  });

  it('no proyecta cuando el backend no tiene historial suficiente', () => {
    const base = respuesta();
    const sinHistorial = respuesta({
      predicciones: {
        ...base.predicciones,
        demandaEstimadaProximoPeriodo: null,
        confiabilidad: null,
        historialPorPeriodo: [{ periodo: '2025-2', solicitudes: 20 }],
      },
    });
    expect(proyeccionTotal(sinHistorial)).toBeNull();
    expect(proyeccionTotal(null)).toBeNull();
    expect(historial(null)).toEqual([]);
  });

  it('encuentra el mes con más solicitudes', () => {
    expect(mesDeMayorDemanda(respuesta())).toEqual({ mes: 'Junio', solicitudes: 16 });
  });

  it('no hay mes de mayor demanda si todos están en cero', () => {
    const sinSolicitudes = respuesta({ tendenciasTemporales: [{ mes: 'Enero', solicitudes: 0, porcentaje: 0 }] });
    expect(mesDeMayorDemanda(sinSolicitudes)).toBeNull();
  });

  it('traduce la tendencia a texto e icono', () => {
    expect(etiquetaTendencia('DECRECIENTE')).toBe('Decreciente');
    expect(iconoTendencia('CRECIENTE')).toBe('trending_up');
  });
});
