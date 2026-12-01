<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Expediente;
use App\Models\Nna;
use App\Models\Representante;
use App\Support\Auditoria;
use App\Support\Correlativo;
use App\Support\Jurisdiccion;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class ExpedienteController extends Controller
{
    private const RELACIONES = ['nna', 'representante', 'registradoPor'];

    public function index(Request $request)
    {
        $query = Expediente::with(self::RELACIONES);

        if ($request->has('estatus')) {
            $query->where('estatus', $request->estatus);
        }

        if ($request->has('prioridad')) {
            $query->where('prioridad', $request->prioridad);
        }

        if ($request->has('tipificacion')) {
            $query->where('tipificacion', $request->tipificacion);
        }

        if ($request->has('sector')) {
            $query->where('sector', $request->sector);
        }

        if ($request->has('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('codigo', 'like', "%{$search}%")
                  ->orWhereHas('nna', function ($n) use ($search) {
                      $n->where('nombres', 'like', "%{$search}%")
                        ->orWhere('apellidos', 'like', "%{$search}%")
                        ->orWhere('codigo_interno', 'like', "%{$search}%")
                        ->orWhere('documento_identidad', 'like', "%{$search}%")
                        ->orWhereRaw("CONCAT(nombres, ' ', apellidos) like ?", ["%{$search}%"]);
                  })
                  ->orWhereHas('representante', function ($r) use ($search) {
                      $r->where('nombres', 'like', "%{$search}%")
                        ->orWhere('apellidos', 'like', "%{$search}%")
                        ->orWhere('codigo_interno', 'like', "%{$search}%")
                        ->orWhere('cedula', 'like', "%{$search}%")
                        ->orWhereRaw("CONCAT(nombres, ' ', apellidos) like ?", ["%{$search}%"]);
                  });
            });
        }

        $perPage = $request->input('per_page', 10);

        return response()->json($query->orderByDesc('id')->paginate($perPage));
    }

    public function store(Request $request)
    {
        $datos = $request->validate([
            'nna_id' => 'required|exists:nna,id',
            'representante_id' => 'required|exists:representantes,id',
            'sector' => 'required|string|max:60',
            'fecha' => 'required|date|before_or_equal:today',
            'hora_registro' => 'nullable|date_format:H:i',
            'prioridad' => 'required|in:Alta,Media,Baja',
            'tipificacion' => 'nullable|in:Maltrato Físico,Abuso Sexual,Negligencia,Acoso Escolar,Trabajo Infantil,Violencia Psicológica,Abandono,Explotación,Otro',
            'causa' => 'nullable|string',
            'observaciones' => 'nullable|string',
        ], [
            'fecha.before_or_equal' => 'La fecha del expediente no puede ser futura.',
        ]);

        // Validar que el NNA no tenga representantes diferentes en expedientes previos
        $nna = Nna::find($datos['nna_id']);
        $representante = Representante::find($datos['representante_id']);
        
        $expedientesPrevios = Expediente::where('nna_id', $datos['nna_id'])
            ->where('representante_id', '!=', $datos['representante_id'])
            ->with('representante')
            ->get();

        if ($expedientesPrevios->isNotEmpty()) {
            $expedientePrevio = $expedientesPrevios->first();
            $representantePrevio = $expedientePrevio->representante;
            
            $identificadorNna = $nna->codigo_interno . ' - ' . $nna->nombres . ' ' . $nna->apellidos;
            if ($nna->documento_identidad) {
                $identificadorNna .= ' (documento: ' . $nna->documento_identidad . ')';
            }
            
            $cedulaRep = $representantePrevio->cedula ?? 'No registrada';
            
            throw ValidationException::withMessages([
                'representante_id' => [
                    "El NNA {$identificadorNna} " .
                    "ya tiene expedientes registrados con un representante diferente. " .
                    "Representante actual en el sistema: {$representantePrevio->nombres} {$representantePrevio->apellidos} " .
                    "(cédula: {$cedulaRep}). " .
                    "Por favor, utilice el mismo representante o cree un nuevo registro de NNA si corresponde."
                ],
            ]);
        }

        $datos['hora_registro'] = $datos['hora_registro'] ?? now()->format('H:i:s');
        $datos['registrado_por'] = $request->user()->id;
        $datos['estatus'] = 'Registrado';

        $expediente = Correlativo::crear(Expediente::class, 'SICEP-URD-', $datos);

        Auditoria::registrar(
            $request,
            'Creación de expediente',
            'expedientes',
            "Expediente {$expediente->codigo} creado",
            $expediente,
            Auditoria::creacion($expediente),
        );

        return response()->json($expediente->load(self::RELACIONES), 201);
    }

    public function show(Expediente $expediente)
    {
        return response()->json(
            $expediente->load([...self::RELACIONES, 'casos', 'solicitudesArchivo'])
        );
    }

    public function update(Request $request, Expediente $expediente)
    {
        $datos = $request->validate([
            'nna_id' => 'sometimes|exists:nna,id',
            'representante_id' => 'sometimes|exists:representantes,id',
            // 'fecha' es asignable: sin esta regla se podía cambiar a cualquier
            // valor desde la edición.
            'fecha' => 'sometimes|date|before_or_equal:today',
            'sector' => 'sometimes|string|max:60',
            'estatus' => 'sometimes|in:Registrado,En revisión,Aprobado,Observado,Cerrado',
            'estatus_fisico' => 'sometimes|in:Pendiente,En Despacho,En Archivo Central',
            'prioridad' => 'sometimes|in:Alta,Media,Baja',
            'tipificacion' => 'sometimes|nullable|in:Maltrato Físico,Abuso Sexual,Negligencia,Acoso Escolar,Trabajo Infantil,Violencia Psicológica,Abandono,Explotación,Otro',
            'causa' => 'sometimes|nullable|string',
            'observaciones' => 'sometimes|nullable|string',
        ], [
            'fecha.before_or_equal' => 'La fecha del expediente no puede ser futura.',
        ]);

        $soloArchivoFisico = array_keys($datos) === ['estatus_fisico']
            && Jurisdiccion::puedeGestionarArchivoFisico($request->user(), $expediente);

        abort_unless(
            $soloArchivoFisico || Jurisdiccion::puedeEditarExpediente($request->user(), $expediente),
            403,
            'Sólo el consejero asignado al caso puede modificar este expediente.',
        );

        $estatusPrevio = $expediente->estatus;

        if (array_key_exists('estatus', $datos) && $datos['estatus'] !== $estatusPrevio) {
            $datos['cerrado_en'] = $datos['estatus'] === 'Cerrado' ? now() : null;
        }

        // Sólo los campos validados: $request->all() dejaba entrar codigo y
        // registrado_por, que son asignables en el modelo.
        $cambios = Auditoria::actualizar($expediente, $datos);

        $detalle = "Expediente {$expediente->codigo} actualizado";
        if (array_key_exists('estatus', $datos) && $datos['estatus'] !== $estatusPrevio) {
            $detalle .= ": estatus {$estatusPrevio} → {$expediente->estatus}";
        }

        Auditoria::registrar(
            $request,
            'Actualización de expediente',
            'expedientes',
            $detalle,
            $expediente,
            $cambios,
        );

        return response()->json($expediente->load(self::RELACIONES));
    }
}
