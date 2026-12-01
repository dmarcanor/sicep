<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Caso;
use App\Models\Expediente;
use App\Models\Nna;
use App\Models\SolicitudArchivo;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class ReporteController extends Controller
{
    /**
     * Indicadores del período seleccionado, todos calculados sobre la base.
     *
     * No se compara con ningún tramo anterior: la documentación pide
     * "tendencias temporales", que resuelve el propio selector de período.
     */
    public function index(Request $request)
    {
        $request->validate([
            'desde' => 'nullable|date',
            'hasta' => 'nullable|date|after_or_equal:desde',
            'tipificacion' => 'nullable|string|max:120',
            'sector' => 'nullable|string|max:120',
        ]);

        $tipificacion = $request->filled('tipificacion') ? $request->tipificacion : null;
        $sector = $request->filled('sector') ? $request->sector : null;

        $hasta = $request->filled('hasta')
            ? Carbon::parse($request->hasta)->endOfDay()
            : Carbon::now()->endOfMonth()->endOfDay();

        $desde = $request->filled('desde')
            ? Carbon::parse($request->desde)->startOfDay()
            : Carbon::now()->startOfMonth()->startOfDay();

        $dias = (int) $desde->copy()->startOfDay()
            ->diffInDays($hasta->copy()->startOfDay()) + 1;

        return response()->json([
            'periodo' => [
                'desde' => $desde->toDateString(),
                'hasta' => $hasta->toDateString(),
                'dias' => $dias,
            ],
            'filtros' => [
                'tipificacion' => $tipificacion,
                'sector' => $sector,
                'tipificaciones' => Expediente::query()->whereNotNull('tipificacion')
                    ->distinct()->orderBy('tipificacion')->pluck('tipificacion'),
                'sectores' => Expediente::query()->whereNotNull('sector')
                    ->distinct()->orderBy('sector')->pluck('sector'),
            ],
            'expedientes' => $this->expedientes($desde, $hasta, $tipificacion, $sector),
            'resolucion' => $this->resolucion($desde, $hasta, $tipificacion, $sector),
            'casos' => $this->agrupado(Caso::query(), $desde, $hasta, $tipificacion, $sector),
            'solicitudes' => $this->agrupado(SolicitudArchivo::query(), $desde, $hasta, $tipificacion, $sector),
        ]);
    }

    /**
     * Casos agrupados por rango de edad del NNA.
     * Rangos: 0-2 (Primera infancia), 3-5 (Preescolar), 6-11 (Niñez), 12-17 (Adolescencia).
     */
    public function porEdad(Request $request)
    {
        $request->validate([
            'desde' => 'nullable|date',
            'hasta' => 'nullable|date|after_or_equal:desde',
            'tipificacion' => 'nullable|string|max:120',
            'sector' => 'nullable|string|max:120',
        ]);

        $tipificacion = $request->filled('tipificacion') ? $request->tipificacion : null;
        $sector = $request->filled('sector') ? $request->sector : null;

        $hasta = $request->filled('hasta')
            ? Carbon::parse($request->hasta)->endOfDay()
            : Carbon::now()->endOfMonth()->endOfDay();

        $desde = $request->filled('desde')
            ? Carbon::parse($request->desde)->startOfDay()
            : Carbon::now()->startOfMonth()->startOfDay();

        $rangos = [
            ['label' => 'Primera infancia (0-2)', 'min' => 0, 'max' => 2],
            ['label' => 'Preescolar (3-5)', 'min' => 3, 'max' => 5],
            ['label' => 'Niñez (6-11)', 'min' => 6, 'max' => 11],
            ['label' => 'Adolescencia (12-17)', 'min' => 12, 'max' => 17],
        ];

        // Obtener todos los expedientes con sus NNA en el período
        $expedientesQuery = DB::table('expedientes')
            ->join('nna', 'expedientes.nna_id', '=', 'nna.id')
            ->whereBetween('expedientes.fecha', [$desde->toDateString(), $hasta->toDateString()]);

        if ($tipificacion) {
            $expedientesQuery->where('expedientes.tipificacion', $tipificacion);
        }
        if ($sector) {
            $expedientesQuery->where('expedientes.sector', $sector);
        }

        $driver = DB::getDriverName();
        // Calcular edad según el driver de BD
        if ($driver === 'mysql' || $driver === 'mariadb') {
            $edadExpr = 'TIMESTAMPDIFF(YEAR, nna.fecha_nacimiento, expedientes.fecha)';
        } elseif ($driver === 'pgsql') {
            $edadExpr = "EXTRACT(YEAR FROM AGE(expedientes.fecha, nna.fecha_nacimiento))";
        } else {
            // SQLite fallback
            $edadExpr = "CAST((julianday(expedientes.fecha) - julianday(nna.fecha_nacimiento)) / 365.25 AS INTEGER)";
        }

        $expedientes = $expedientesQuery->selectRaw("{$edadExpr} as edad")->get();

        $resultados = [];
        $total = 0;

        foreach ($rangos as $rango) {
            $count = $expedientes->filter(function ($exp) use ($rango) {
                return $exp->edad >= $rango['min'] && $exp->edad <= $rango['max'];
            })->count();

            $resultados[] = [
                'rango' => $rango['label'],
                'min' => $rango['min'],
                'max' => $rango['max'],
                'total' => $count,
            ];
            $total += $count;
        }

        return response()->json([
            'periodo' => [
                'desde' => $desde->toDateString(),
                'hasta' => $hasta->toDateString(),
            ],
            'rangos' => $resultados,
            'total' => $total,
        ]);
    }

    /**
     * Comparativo entre períodos (años completos o trimestres específicos).
     * Permite comparar indicadores entre múltiples períodos seleccionados.
     */
    public function comparativo(Request $request)
    {
        $request->validate([
            'periodos' => 'required|string',
            'tipificacion' => 'nullable|string|max:120',
            'sector' => 'nullable|string|max:120',
        ]);

        // Decodificar el JSON de periodos
        $periodos = json_decode($request->periodos, true);
        
        if (!is_array($periodos) || count($periodos) < 2 || count($periodos) > 10) {
            return response()->json([
                'message' => 'El campo periodos debe ser un array con entre 2 y 10 elementos.',
            ], 422);
        }

        // Validar cada período
        foreach ($periodos as $index => $periodo) {
            if (!isset($periodo['desde']) || !isset($periodo['hasta'])) {
                return response()->json([
                    'message' => "El período {$index} debe tener 'desde' y 'hasta'.",
                ], 422);
            }
            
            try {
                $desdeDate = Carbon::parse($periodo['desde']);
                $hastaDate = Carbon::parse($periodo['hasta']);
                if ($hastaDate->lt($desdeDate)) {
                    return response()->json([
                        'message' => "El período {$index}: 'hasta' debe ser posterior a 'desde'.",
                    ], 422);
                }
            } catch (\Exception $e) {
                return response()->json([
                    'message' => "El período {$index} tiene fechas inválidas.",
                ], 422);
            }
        }

        $tipificacion = $request->filled('tipificacion') ? $request->tipificacion : null;
        $sector = $request->filled('sector') ? $request->sector : null;

        $comparacion = [];

        foreach ($periodos as $periodo) {
            $desde = Carbon::parse($periodo['desde'])->startOfDay();
            $hasta = Carbon::parse($periodo['hasta'])->endOfDay();
            $etiqueta = $periodo['etiqueta'] ?? $desde->format('Y') . ($desde->format('Y') !== $hasta->format('Y') ? '' : '');

            $expedientesData = $this->expedientes($desde, $hasta, $tipificacion, $sector);

            $comparacion[] = [
                'etiqueta' => $etiqueta,
                'desde' => $desde->toDateString(),
                'hasta' => $hasta->toDateString(),
                'total_expedientes' => $expedientesData['total'],
                'total_cerrados' => $expedientesData['total_cerrados'],
                'por_tipificacion' => $expedientesData['por_tipificacion'],
                'por_sector' => $expedientesData['por_sector'],
                'por_estatus' => $expedientesData['por_estatus'],
                'por_prioridad' => $expedientesData['por_prioridad'],
            ];
        }

        // Calcular variaciones entre el primer y último período
        $variaciones = [];
        if (count($comparacion) >= 2) {
            $primero = $comparacion[0]['total_expedientes'];
            $ultimo = $comparacion[count($comparacion) - 1]['total_expedientes'];
            $variaciones['total_expedientes'] = $primero > 0
                ? round((($ultimo - $primero) / $primero) * 100, 1)
                : null;
        }

        return response()->json([
            'comparacion' => $comparacion,
            'variaciones' => $variaciones,
        ]);
    }

    /**
     * Análisis trimestral por sector (parroquia).
     * Muestra cuántos casos tuvo cada sector en cada trimestre de los años indicados.
     */
    public function trimestralSector(Request $request)
    {
        $request->validate([
            'anio' => 'nullable|integer|min:2020|max:2030',
            'tipificacion' => 'nullable|string|max:120',
        ]);

        $anio = $request->filled('anio') ? (int) $request->anio : (int) Carbon::now()->format('Y');
        $tipificacion = $request->filled('tipificacion') ? $request->tipificacion : null;

        $trimestres = [
            ['label' => 'Q1 (Ene-Mar)', 'desde' => "{$anio}-01-01", 'hasta' => "{$anio}-03-31"],
            ['label' => 'Q2 (Abr-Jun)', 'desde' => "{$anio}-04-01", 'hasta' => "{$anio}-06-30"],
            ['label' => 'Q3 (Jul-Sep)', 'desde' => "{$anio}-07-01", 'hasta' => "{$anio}-09-30"],
            ['label' => 'Q4 (Oct-Dic)', 'desde' => "{$anio}-10-01", 'hasta' => "{$anio}-12-31"],
        ];

        // Obtener todos los sectores
        $sectores = Expediente::query()
            ->whereNotNull('sector')
            ->distinct()
            ->orderBy('sector')
            ->pluck('sector');

        $resultado = [];
        $totalesPorTrimestre = [];

        foreach ($trimestres as $tri) {
            $query = Expediente::query()
                ->whereBetween('fecha', [$tri['desde'], $tri['hasta']]);

            if ($tipificacion) {
                $query->where('tipificacion', $tipificacion);
            }

            $porSector = (clone $query)
                ->selectRaw('sector, count(*) as total')
                ->groupBy('sector')
                ->orderByDesc('total')
                ->pluck('total', 'sector')
                ->toArray();

            $totalTri = array_sum($porSector);
            $totalesPorTrimestre[$tri['label']] = $totalTri;

            foreach ($sectores as $sector) {
                if (!isset($resultado[$sector])) {
                    $resultado[$sector] = ['sector' => $sector];
                }
                $resultado[$sector][$tri['label']] = $porSector[$sector] ?? 0;
            }
        }

        // Calcular total por sector
        foreach ($resultado as $sector => &$data) {
            $data['total'] = array_sum(array_filter($data, fn($k) => str_starts_with($k, 'Q'), ARRAY_FILTER_USE_KEY));
        }

        return response()->json([
            'anio' => $anio,
            'trimestres' => $trimestres,
            'sectores' => array_values($resultado),
            'totales_por_trimestre' => $totalesPorTrimestre,
        ]);
    }

    /**
     * Recorta la consulta al motivo o al sector elegido. Sin esta el módulo
     * sólo sabía hablar en general, y lo que se necesita es poder mirar una
     * vulneración concreta.
     */
    private function acotar($query, ?string $tipificacion, ?string $sector)
    {
        return $query
            ->when($tipificacion, fn ($q) => $q->where('tipificacion', $tipificacion))
            ->when($sector, fn ($q) => $q->where('sector', $sector));
    }

    private function enPeriodo($query, Carbon $desde, Carbon $hasta)
    {
        return $query->whereBetween('fecha', [$desde->toDateString(), $hasta->toDateString()]);
    }

    private function expedientes(Carbon $desde, Carbon $hasta, ?string $tipificacion, ?string $sector): array
    {
        $base = fn () => $this->acotar($this->enPeriodo(Expediente::query(), $desde, $hasta), $tipificacion, $sector);

        return [
            'total' => $base()->count(),
            'total_cerrados' => $base()->where('estatus', 'Cerrado')->count(),
            'por_estatus' => $base()->selectRaw('estatus, count(*) as total')->groupBy('estatus')->get(),
            'por_prioridad' => $base()->selectRaw('prioridad, count(*) as total')->groupBy('prioridad')->get(),
            'por_sector' => $base()->selectRaw('sector, count(*) as total')->groupBy('sector')->orderByDesc('total')->get(),
            'por_tipificacion' => $base()->whereNotNull('tipificacion')
                ->selectRaw('tipificacion, count(*) as total')->groupBy('tipificacion')->orderByDesc('total')->get(),
        ];
    }

    /**
     * Tiempo medio entre la fecha del expediente y su cierre efectivo. Se dice
     * cuántos entran en la media: sin esa cifra el número no es interpretable.
     */
    private function resolucion(Carbon $desde, Carbon $hasta, ?string $tipificacion, ?string $sector): array
    {
        $cerrados = $this->acotar(
            Expediente::query()
                ->whereNotNull('cerrado_en')
                ->whereBetween('cerrado_en', [$desde, $hasta]),
            $tipificacion,
            $sector,
        );

        $promedio = (clone $cerrados)->selectRaw('AVG(DATEDIFF(cerrado_en, fecha)) as dias')->value('dias');

        return [
            'expedientes_cerrados' => (clone $cerrados)->count(),
            'dias_promedio' => $promedio === null ? null : round((float) $promedio, 1),
        ];
    }

    private function agrupado($query, Carbon $desde, Carbon $hasta, ?string $tipificacion, ?string $sector): array
    {
        $base = fn () => (clone $query)
            ->whereBetween('created_at', [$desde, $hasta])
            ->when(
                $tipificacion || $sector,
                fn ($q) => $q->whereHas('expediente', fn ($e) => $this->acotar($e, $tipificacion, $sector)),
            );

        return [
            'total' => $base()->count(),
            'por_estatus' => $base()->selectRaw('estatus, count(*) as total')->groupBy('estatus')->get(),
        ];
    }
}
