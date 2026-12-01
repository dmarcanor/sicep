<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Representante;
use App\Support\Auditoria;
use App\Support\CodigoInterno;
use Illuminate\Http\Request;

class RepresentanteController extends Controller
{
    public function index(Request $request)
    {
        $query = Representante::query();

        if ($request->has('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('nombres', 'like', "%{$search}%")
                  ->orWhere('apellidos', 'like', "%{$search}%")
                  ->orWhere('codigo_interno', 'like', "%{$search}%")
                  ->orWhere('cedula', 'like', "%{$search}%")
                  ->orWhereRaw("CONCAT(nombres, ' ', apellidos) like ?", ["%{$search}%"]);
            });
        }

        $representantes = $query->withCount('expedientes')->orderByDesc('id')->get();
        
        return response()->json($representantes);
    }

    public function store(Request $request)
    {
        $datos = $request->validate([
            'cedula' => 'required|string|unique:representantes',
            'nombres' => 'required|string|max:25',
            'apellidos' => 'required|string|max:25',
            'telefono' => 'nullable|string|max:15',
            'direccion' => 'nullable|string',
            'email' => 'nullable|email|max:255',
            'profesion' => 'nullable|string|max:255',
            'lugar_trabajo' => 'nullable|string|max:255',
        ]);

        // Generar código interno único
        $datos['codigo_interno'] = CodigoInterno::generar('representantes', 'REP-');

        $representante = Representante::create($datos);

        Auditoria::registrar(
            $request,
            'Registro de representante',
            'representantes',
            "Representante {$representante->codigo_interno} - {$representante->nombres} {$representante->apellidos} registrado",
            $representante,
            Auditoria::creacion($representante),
        );

        return response()->json($representante, 201);
    }

    public function show(Representante $representante)
    {
        return response()->json($representante->load('expedientes'));
    }

    public function update(Request $request, Representante $representante)
    {
        $datos = $request->validate([
            'cedula' => 'sometimes|string|unique:representantes,cedula,' . $representante->id,
            'nombres' => 'sometimes|string|max:25',
            'apellidos' => 'sometimes|string|max:25',
            'telefono' => 'sometimes|nullable|string|max:15',
            'direccion' => 'sometimes|nullable|string',
            'email' => 'sometimes|nullable|email|max:255',
            'profesion' => 'sometimes|nullable|string|max:255',
            'lugar_trabajo' => 'sometimes|nullable|string|max:255',
        ]);

        $cambios = Auditoria::actualizar($representante, $datos);

        Auditoria::registrar(
            $request,
            'Actualización de representante',
            'representantes',
            "Representante {$representante->codigo_interno} - {$representante->nombres} {$representante->apellidos} actualizado",
            $representante,
            $cambios,
        );

        return response()->json($representante);
    }

    /**
     * Verifica si una cédula ya está registrada (para validación en tiempo real).
     */
    public function buscarPorCedula($cedula)
    {
        $representante = Representante::where('cedula', $cedula)->with('expedientes')->first();
        
        return response()->json([
            'existe' => $representante !== null,
            'representante' => $representante,
            'tiene_expedientes' => $representante && $representante->expedientes->count() > 0,
            'cantidad_expedientes' => $representante ? $representante->expedientes->count() : 0,
        ]);
    }

    /**
     * Verifica si ya existe un representante con los mismos datos básicos.
     * Si viene cédula, busca solo por cédula (identificador único).
     * Si no viene cédula, busca por nombre + apellidos.
     * Previene duplicados.
     */
    public function verificarDuplicado(Request $request)
    {
        $request->validate([
            'nombres' => 'nullable|string',
            'apellidos' => 'nullable|string',
            'cedula' => 'nullable|string',
            'exclude_id' => 'nullable|integer',
        ]);

        // Si viene cédula, buscar solo por cédula (es el identificador único)
        if ($request->filled('cedula')) {
            $query = Representante::where('cedula', $request->cedula);
        } 
        // Si no viene cédula pero sí nombres y apellidos, buscar por nombre completo
        elseif ($request->filled('nombres') && $request->filled('apellidos')) {
            $query = Representante::where('nombres', strtoupper(trim($request->nombres)))
                ->where('apellidos', strtoupper(trim($request->apellidos)));
        } 
        // Si no hay suficientes datos para buscar, no hay duplicado
        else {
            return response()->json([
                'existe' => false,
                'representante' => null,
                'cantidad_expedientes' => 0,
            ]);
        }

        if ($request->filled('exclude_id')) {
            $query->where('id', '!=', $request->exclude_id);
        }

        $representante = $query->withCount('expedientes')->first();

        return response()->json([
            'existe' => $representante !== null,
            'representante' => $representante,
            'cantidad_expedientes' => $representante ? $representante->expedientes_count : 0,
        ]);
    }
}
