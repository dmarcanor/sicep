<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Support\Auditoria;
use App\Support\CodigoInterno;
use App\Models\Nna;
use Illuminate\Http\Request;

class NnaController extends Controller
{
    public function index(Request $request)
    {
        $query = Nna::query();

        if ($request->has('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('nombres', 'like', "%{$search}%")
                  ->orWhere('apellidos', 'like', "%{$search}%")
                  ->orWhere('codigo_interno', 'like', "%{$search}%")
                  ->orWhere('documento_identidad', 'like', "%{$search}%")
                  ->orWhereRaw("CONCAT(nombres, ' ', apellidos) like ?", ["%{$search}%"]);
            });
        }

        // La columna "Expedientes" del listado se alimenta de este conteo; sin él
        // la relación no viaja y siempre se muestra 0.
        return response()->json(
            $query->withCount('expedientes')->orderByDesc('id')->get()
        );
    }

    public function store(Request $request)
    {
        $datos = $request->validate([
            'documento_identidad' => 'nullable|string|unique:nna,documento_identidad',
            'nombres' => 'required|string|max:25',
            'apellidos' => 'required|string|max:25',
            'fecha_nacimiento' => 'required|date|before_or_equal:today',
            'sexo' => 'required|in:Masculino,Femenino',
            'lugar_nacimiento' => 'nullable|string|max:255',
            'observaciones' => 'nullable|string',
        ], [
            'fecha_nacimiento.before_or_equal' => 'La fecha de nacimiento no puede ser futura.',
            'documento_identidad.unique' => 'Este documento de identidad ya está registrado.',
        ]);

        // Generar código interno único para el NNA
        $datos['codigo_interno'] = CodigoInterno::generar('nna', 'NNA-');

        $nna = Nna::create($datos);

        Auditoria::registrar(
            $request,
            'Registro de NNA',
            'nna',
            "NNA {$nna->codigo_interno} - {$nna->nombres} {$nna->apellidos} registrado",
            $nna,
            Auditoria::creacion($nna),
        );

        return response()->json($nna, 201);
    }

    public function show(Nna $nna)
    {
        return response()->json($nna->load('expedientes'));
    }

    public function update(Request $request, Nna $nna)
    {
        $datos = $request->validate([
            'documento_identidad' => 'sometimes|nullable|string|unique:nna,documento_identidad,' . $nna->id,
            'nombres' => 'sometimes|string|max:25',
            'apellidos' => 'sometimes|string|max:25',
            'fecha_nacimiento' => 'sometimes|date|before_or_equal:today',
            'sexo' => 'sometimes|in:Masculino,Femenino',
            'lugar_nacimiento' => 'sometimes|nullable|string|max:255',
            'observaciones' => 'sometimes|nullable|string',
        ], [
            'fecha_nacimiento.before_or_equal' => 'La fecha de nacimiento no puede ser futura.',
        ]);

        $cambios = Auditoria::actualizar($nna, $datos);

        Auditoria::registrar(
            $request,
            'Actualización de NNA',
            'nna',
            "NNA {$nna->codigo_interno} - {$nna->nombres} {$nna->apellidos} actualizado",
            $nna,
            $cambios,
        );

        return response()->json($nna);
    }

    /**
     * Verifica si un documento ya está registrado (para validación en tiempo real).
     */
    public function verificarDocumento($documento)
    {
        $nna = Nna::where('documento_identidad', $documento)->with('expedientes')->first();
        
        return response()->json([
            'existe' => $nna !== null,
            'nna' => $nna,
            'tiene_historial' => $nna && $nna->expedientes->count() > 0,
            'cantidad_expedientes' => $nna ? $nna->expedientes->count() : 0,
        ]);
    }

    /**
     * Verifica si ya existe un NNA con los mismos datos básicos (nombre + fecha + sexo).
     * Esto previene duplicados cuando el mismo niño es registrado con documentos diferentes.
     */
    public function verificarDuplicado(Request $request)
    {
        $request->validate([
            'nombres' => 'required|string',
            'apellidos' => 'required|string',
            'fecha_nacimiento' => 'required|date',
            'sexo' => 'required|in:Masculino,Femenino',
            'exclude_id' => 'nullable|integer',
        ]);

        $query = Nna::where('nombres', strtoupper(trim($request->nombres)))
            ->where('apellidos', strtoupper(trim($request->apellidos)))
            ->where('fecha_nacimiento', $request->fecha_nacimiento)
            ->where('sexo', $request->sexo);

        // Al editar, el propio registro no cuenta como duplicado
        if ($request->filled('exclude_id')) {
            $query->where('id', '!=', $request->exclude_id);
        }

        $nna = $query->withCount('expedientes')->first();

        return response()->json([
            'existe' => $nna !== null,
            'nna' => $nna,
            'cantidad_expedientes' => $nna ? $nna->expedientes_count : 0,
        ]);
    }

    /**
     * Devuelve los expedientes abiertos de un NNA.
     */
    public function expedientesAbiertos(Nna $nna)
    {
        $abiertos = $nna->expedientes()
            ->where('estatus', '!=', 'Cerrado')
            ->get();

        return response()->json([
            'total' => $abiertos->count(),
            'expedientes' => $abiertos->map(fn ($e) => [
                'id' => $e->id,
                'codigo' => $e->codigo,
                'fecha' => $e->fecha,
                'estatus' => $e->estatus,
                'prioridad' => $e->prioridad,
            ]),
        ]);
    }
}
