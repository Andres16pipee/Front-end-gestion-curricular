import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  LOCALE_ID,
  OnChanges,
  OnDestroy,
  OnInit,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatButtonModule } from '@angular/material/button';
import { Chart, registerables } from 'chart.js';
import { Subscription } from 'rxjs';
import { EstadisticasService } from '@features/modulo-estadistico/services/estadisticas.service';
import { EstadisticasPorProcesoResponse, ProcesoDetallado } from '@features/modulo-estadistico/models/generales.model';
import { ESTADOS_APILADOS, FilaProceso, graficoProcesos } from '../../dashboard-estadistico.graficos';

Chart.register(...registerables);

export interface ProcesoData extends FilaProceso {
  clave: string;
  totalSolicitudes: number;
  porcentajeAprobacion: number;
}

/**
 * Nombre visible de cada proceso, por la clave que envía el backend (TipoProcesoSolicitud: "Homologacion",
 * "Paz y Salvo", "Reingreso", "Cursos de Verano", "ECAES"), sin tildes y en minúsculas. Cortos, porque van en el eje.
 */
const NOMBRES_PROCESO: Record<string, string> = {
  reingreso: 'Reingreso',
  homologacion: 'Homologación',
  'cursos de verano': 'Cursos de Verano',
  ecaes: 'Pruebas ECAES',
  'paz y salvo': 'Paz y Salvo',
};

export function nombreProceso(clave: string): string {
  return NOMBRES_PROCESO[clave.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()] ?? clave;
}

/**
 * Solicitudes por proceso en barras apiladas por estado: compara el volumen de los procesos y cómo se resolvieron.
 * Trae una tabla con las mismas cifras para quien no puede leer el gráfico (lector de pantalla, colores).
 */
@Component({
  selector: 'app-estadisticas-por-proceso',
  imports: [CommonModule, MatCardModule, MatIconModule, MatProgressSpinnerModule, MatButtonModule],
  templateUrl: './estadisticas-por-proceso.component.html',
  styleUrl: './estadisticas-por-proceso.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EstadisticasPorProcesoComponent implements OnInit, OnDestroy, OnChanges {
  private estadisticasService = inject(EstadisticasService);
  private locale = inject(LOCALE_ID);

  readonly autoLoad = input(true);
  readonly periodoAcademico = input<string>();
  readonly idPrograma = input<number>();

  readonly procesosData = signal<ProcesoData[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly verTabla = signal(false);
  readonly estados = ESTADOS_APILADOS;

  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('grafico');
  private grafico: Chart | null = null;
  private subscription = new Subscription();

  ngOnInit(): void {
    if (this.autoLoad()) {
      this.cargarDatos();
    }
  }

  ngOnChanges(): void {
    if (this.autoLoad()) {
      this.cargarDatos();
    }
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
    this.grafico?.destroy();
  }

  cargarDatos(): void {
    this.loading.set(true);
    this.error.set(null);

    const filtros: { periodoAcademico?: string; idPrograma?: number } = {};
    const periodoAcademico = this.periodoAcademico();
    if (periodoAcademico && periodoAcademico.trim() !== '' && periodoAcademico !== 'todos') {
      filtros.periodoAcademico = periodoAcademico.trim();
    }
    const idPrograma = this.idPrograma();
    if (idPrograma !== undefined && idPrograma !== null && !isNaN(idPrograma) && idPrograma > 0) {
      filtros.idPrograma = idPrograma;
    }

    const sub = this.estadisticasService.getEstadisticasDetalladasPorProceso(filtros).subscribe({
      next: (response: EstadisticasPorProcesoResponse) => {
        this.procesosData.set(this.procesarDatos(response.estadisticasPorProceso));
        this.loading.set(false);
        this.dibujar();
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Error al cargar estadísticas por proceso');
      },
    });
    this.subscription.add(sub);
  }

  private procesarDatos(estadisticasPorProceso: Record<string, ProcesoDetallado>): ProcesoData[] {
    return Object.entries(estadisticasPorProceso)
      .map(([clave, datos]) => {
        const total = datos.totalSolicitudes || 0;
        const aprobadas = datos.aprobadas || 0;
        return {
          clave,
          nombre: nombreProceso(clave),
          totalSolicitudes: total,
          aprobadas,
          rechazadas: datos.rechazadas || 0,
          enProceso: datos.enProceso || 0,
          enviadas: datos.enviadas || 0,
          porcentajeAprobacion: total > 0 ? (aprobadas / total) * 100 : 0,
        };
      })
      .sort((a, b) => b.totalSolicitudes - a.totalSolicitudes);
  }

  /** Espera a que la vista cree el <canvas> antes de dibujar. */
  private dibujar(): void {
    requestAnimationFrame(() => {
      const canvas = this.canvas()?.nativeElement;
      if (!canvas) return;
      this.grafico?.destroy();
      this.grafico = new Chart(canvas, graficoProcesos(this.procesosData(), this.locale));
    });
  }
}
