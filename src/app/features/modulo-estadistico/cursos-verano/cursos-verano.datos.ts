import {
  AnalisisPrograma,
  CursosVeranoResponse,
  MateriaPrediccion,
  ProgramaPrediccion,
  TopMateria,
} from '@features/modulo-estadistico/models/cursos-verano.model';

export type Tendencia = 'CRECIENTE' | 'DECRECIENTE' | 'ESTABLE';

/** Una fila de las tablas de demanda: lo observado y, si el backend la calculó, su proyección. */
export interface FilaDemanda {
  nombre: string;
  solicitudes: number;
  /** Parte del total de solicitudes del periodo filtrado. */
  porcentaje: number;
  estimada: number | null;
  variacion: number | null;
  tendencia: Tendencia | null;
}

/** Demanda total del periodo y la estimada para el siguiente, con su variación. */
export interface Proyeccion {
  actual: number;
  estimada: number;
  porcentajeVariacion: number;
}

function clave(nombre: string): string {
  return nombre.trim().toLowerCase();
}

/** Une lo observado con la predicción del mismo nombre (materia o programa). */
function unir(
  observado: (TopMateria | AnalisisPrograma)[] | undefined,
  predicciones: (MateriaPrediccion | ProgramaPrediccion)[]
): FilaDemanda[] {
  const porNombre = new Map(predicciones.map((p) => [clave(p.nombre), p]));
  return (observado ?? []).map((fila) => {
    const prediccion = porNombre.get(clave(fila.nombre));
    return {
      nombre: fila.nombre,
      solicitudes: fila.solicitudes,
      porcentaje: fila.porcentaje,
      estimada: prediccion?.demandaEstimada ?? null,
      variacion: prediccion?.variacion ?? null,
      tendencia: prediccion?.tendencia ?? null,
    };
  });
}

/** Las 10 materias más pedidas, cada una con su proyección. */
export function demandaPorMateria(datos: CursosVeranoResponse | null): FilaDemanda[] {
  const p = datos?.predicciones;
  const predicciones = [
    ...(p?.materiasConTendenciaCreciente ?? []),
    ...(p?.materiasConTendenciaDecreciente ?? []),
    ...(p?.materiasEstables ?? []),
  ];
  return unir(datos?.topMaterias, predicciones);
}

/** Todos los programas con solicitudes, cada uno con su proyección. */
export function demandaPorPrograma(datos: CursosVeranoResponse | null): FilaDemanda[] {
  return unir(datos?.analisisPorPrograma, datos?.predicciones?.todasLasPrediccionesPorPrograma ?? []);
}

/** Null sin solicitudes: sin datos no hay nada que proyectar. */
export function proyeccionTotal(datos: CursosVeranoResponse | null): Proyeccion | null {
  const actual = datos?.resumen?.totalSolicitudes ?? 0;
  const estimada = datos?.predicciones?.demandaEstimadaProximoPeriodo;
  if (actual === 0 || estimada === undefined || estimada === null) {
    return null;
  }
  return { actual, estimada, porcentajeVariacion: Math.round(((estimada - actual) / actual) * 100) };
}

/** Mes con más solicitudes, o null si ningún mes tiene. */
export function mesDeMayorDemanda(datos: CursosVeranoResponse | null): { mes: string; solicitudes: number } | null {
  const meses = datos?.tendenciasTemporales ?? [];
  const pico = meses.reduce<(typeof meses)[number] | null>(
    (max, m) => (m.solicitudes > (max?.solicitudes ?? 0) ? m : max),
    null
  );
  return pico ? { mes: pico.mes, solicitudes: pico.solicitudes } : null;
}

const ETIQUETAS_TENDENCIA: Record<Tendencia, string> = {
  CRECIENTE: 'Creciente',
  DECRECIENTE: 'Decreciente',
  ESTABLE: 'Estable',
};

const ICONOS_TENDENCIA: Record<Tendencia, string> = {
  CRECIENTE: 'trending_up',
  DECRECIENTE: 'trending_down',
  ESTABLE: 'trending_flat',
};

export function etiquetaTendencia(tendencia: Tendencia): string {
  return ETIQUETAS_TENDENCIA[tendencia];
}

export function iconoTendencia(tendencia: Tendencia): string {
  return ICONOS_TENDENCIA[tendencia];
}
