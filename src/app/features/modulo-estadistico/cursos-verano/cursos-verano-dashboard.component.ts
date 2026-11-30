import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  OnDestroy,
  inject,
  DestroyRef,
  computed,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Chart, registerables } from 'chart.js';

import { EstadisticasService } from '@features/modulo-estadistico/services/estadisticas.service';
import { esErrorDeAcceso, mensajeErrorDeAcceso } from '@core/utils/http-error.utils';
import { PeriodoFiltroSelectorComponent } from '@shared/components/periodo-filtro-selector/periodo-filtro-selector.component';
import { descargarBlob } from '@core/utils/download.util';
import { CursosVeranoResponse } from '@features/modulo-estadistico/models/cursos-verano.model';
import { SnackbarService } from '@core/services/snackbar.service';
import { RecomendacionesCursosVeranoComponent } from './recomendaciones-cursos-verano/recomendaciones-cursos-verano.component';
import { COLORS, conAlfa } from '@core/design-system/design-tokens';
import {
  Tendencia,
  demandaPorMateria,
  demandaPorPrograma,
  etiquetaTendencia,
  iconoTendencia,
  mesDeMayorDemanda,
  proyeccionTotal,
} from './cursos-verano.datos';

interface FiltrosCursosVerano {
  periodoAcademico?: string;
  idPrograma?: number;
}

type Pestana = 'demanda' | 'recomendaciones';

Chart.register(...registerables);

/**
 * Panel de cursos de verano: para planear la oferta. Muestra la demanda observada por materia,
 * programa y mes junto con la proyección del backend (regresión lineal sobre la demanda mensual)
 * y las recomendaciones que se derivan de ella. Los estados de las solicitudes ya están en el
 * resumen general, así que aquí no se repiten.
 */
@Component({
  selector: 'app-cursos-verano-dashboard',
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatCardModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatButtonModule,
    MatFormFieldModule,
    MatSelectModule,
    PeriodoFiltroSelectorComponent,
    RecomendacionesCursosVeranoComponent,
  ],
  templateUrl: './cursos-verano-dashboard.component.html',
  styleUrls: ['../dashboard-comun.css', './cursos-verano-dashboard.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CursosVeranoDashboardComponent implements OnInit, OnDestroy {
  private estadisticasService = inject(EstadisticasService);
  private snackbar = inject(SnackbarService);
  private fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly data = signal<CursosVeranoResponse | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly ultimaActualizacion = signal<Date>(new Date());
  readonly pestana = signal<Pestana>('demanda');

  filtrosForm: FormGroup | null = null;
  readonly programasDisponibles = signal<{ id: number; nombre: string }[]>([]);

  readonly materias = computed(() => demandaPorMateria(this.data()));
  readonly programas = computed(() => demandaPorPrograma(this.data()));
  readonly proyeccion = computed(() => proyeccionTotal(this.data()));
  readonly mesPico = computed(() => mesDeMayorDemanda(this.data()));
  readonly recomendaciones = computed(() => this.data()?.recomendaciones ?? []);
  readonly alertasCriticas = computed(() => this.data()?.predicciones?.alertasCriticas ?? []);
  readonly totalAvisos = computed(() => this.recomendaciones().length + this.alertasCriticas().length);

  private chartTendencias: Chart | null = null;

  ngOnInit(): void {
    this.filtrosForm = this.fb.group({
      periodoAcademico: [''],
      idPrograma: [''],
    });

    this.estadisticasService
      .getProgramasDisponibles()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((programas) => this.programasDisponibles.set(programas));

    this.cargarDatos();
  }

  ngOnDestroy(): void {
    this.destruirGrafico();
  }

  // ===== Datos =====

  obtenerFiltrosActuales(): FiltrosCursosVerano {
    const valores = this.filtrosForm?.value ?? {};
    const filtros: FiltrosCursosVerano = {};
    if (valores.periodoAcademico) {
      filtros.periodoAcademico = valores.periodoAcademico;
    }
    if (valores.idPrograma) {
      filtros.idPrograma = valores.idPrograma;
    }
    return filtros;
  }

  cargarDatos(): void {
    this.loading.set(true);
    this.error.set(null);
    this.estadisticasService
      .getCursosVeranoEstadisticas(this.obtenerFiltrosActuales())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.data.set(response);
          this.ultimaActualizacion.set(new Date());
          this.loading.set(false);
          this.dibujarTendencia();
        },
        error: (error: HttpErrorResponse) => {
          this.error.set(
            esErrorDeAcceso(error)
              ? mensajeErrorDeAcceso(error)
              : 'Error al cargar datos del backend. Verifique que el servidor esté ejecutándose.'
          );
          this.loading.set(false);
        },
      });
  }

  aplicarFiltros(): void {
    this.cargarDatos();
  }

  limpiarFiltros(): void {
    this.filtrosForm?.patchValue({ periodoAcademico: '', idPrograma: '' });
    this.cargarDatos();
  }

  onPeriodoChange(periodo: string): void {
    this.filtrosForm?.patchValue({ periodoAcademico: periodo });
  }

  /** Al volver a "Demanda" el <canvas> se crea de nuevo y hay que redibujar la tendencia. */
  cambiarPestana(pestana: Pestana): void {
    this.pestana.set(pestana);
    if (pestana === 'demanda') {
      this.dibujarTendencia();
    }
  }

  // ===== Presentación =====

  etiquetaTendencia(tendencia: Tendencia): string {
    return etiquetaTendencia(tendencia);
  }

  iconoTendencia(tendencia: Tendencia): string {
    return iconoTendencia(tendencia);
  }

  // ===== Gráfico =====

  /** Espera a que la vista cree el <canvas> (tras el cambio de señales) antes de dibujar. */
  private dibujarTendencia(): void {
    requestAnimationFrame(() => {
      const canvas = document.getElementById('tendenciasChart') as HTMLCanvasElement | null;
      const meses = this.data()?.tendenciasTemporales ?? [];
      if (!canvas || meses.length === 0) {
        return;
      }
      this.destruirGrafico();
      this.chartTendencias = new Chart(canvas, {
        type: 'line',
        data: {
          labels: meses.map((t) => t.mes),
          datasets: [
            {
              label: 'Solicitudes',
              data: meses.map((t) => t.solicitudes),
              borderColor: COLORS.tertiary,
              backgroundColor: conAlfa(COLORS.tertiary, 0.1),
              fill: true,
              tension: 0.1,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });
    });
  }

  private destruirGrafico(): void {
    this.chartTendencias?.destroy();
    this.chartTendencias = null;
  }

  // ===== Exportación =====

  /** estadisticas_cursos_verano[_{periodo}][_programa_{id}].{extension} */
  generarNombreArchivo(extension: 'pdf' | 'xlsx', filtros: FiltrosCursosVerano): string {
    let nombre = 'estadisticas_cursos_verano';
    if (filtros.periodoAcademico) {
      nombre += `_${filtros.periodoAcademico.replace(/-/g, '_')}`;
    }
    if (filtros.idPrograma !== undefined && filtros.idPrograma !== null) {
      nombre += `_programa_${filtros.idPrograma}`;
    }
    return `${nombre}.${extension}`;
  }

  exportarPDF(): void {
    const filtros = this.obtenerFiltrosActuales();
    this.exportar(
      this.estadisticasService.exportarReporteCursosVerano(filtros),
      this.generarNombreArchivo('pdf', filtros),
      'PDF'
    );
  }

  exportarExcel(): void {
    const filtros = this.obtenerFiltrosActuales();
    this.exportar(
      this.estadisticasService.exportarExcelCursosVerano(filtros),
      this.generarNombreArchivo('xlsx', filtros),
      'Excel'
    );
  }

  private exportar(peticion$: Observable<Blob>, nombreArchivo: string, formato: string): void {
    peticion$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (blob) => {
        if (blob && blob.size > 0) {
          descargarBlob(blob, nombreArchivo);
          this.snackbar.exito(`Reporte ${formato} descargado exitosamente`);
        } else {
          this.snackbar.error(`El archivo ${formato} está vacío o corrupto`);
        }
      },
      error: (error: HttpErrorResponse) => {
        this.snackbar.error(
          esErrorDeAcceso(error) ? mensajeErrorDeAcceso(error) : `Error al exportar el reporte ${formato}`
        );
      },
    });
  }
}
