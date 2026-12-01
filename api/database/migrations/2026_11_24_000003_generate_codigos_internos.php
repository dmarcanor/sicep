<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Genera códigos internos para NNA y Representantes existentes.
     * Se ejecuta después de agregar las columnas. Es idempotente: solo
     * actualiza registros que no tienen código_interno.
     */
    public function up(): void
    {
        // Verificar que las columnas existen antes de intentar actualizar
        if (!\Illuminate\Support\Facades\Schema::hasColumn('nna', 'codigo_interno')) {
            return;
        }

        // Generar códigos para NNA existentes que no tienen código
        $nnas = DB::table('nna')
            ->whereNull('codigo_interno')
            ->orWhere('codigo_interno', '')
            ->orderBy('id')
            ->get();

        if ($nnas->isNotEmpty()) {
            // Obtener el máximo código existente para continuar la secuencia
            $maxNna = DB::table('nna')
                ->where('codigo_interno', 'like', 'NNA-%')
                ->selectRaw("COALESCE(MAX(CAST(SUBSTRING(codigo_interno, 5) AS UNSIGNED)), 0) AS maximo")
                ->value('maximo');

            foreach ($nnas as $index => $nna) {
                $codigo = 'NNA-' . str_pad((int) $maxNna + $index + 1, 6, '0', STR_PAD_LEFT);
                DB::table('nna')->where('id', $nna->id)->update(['codigo_interno' => $codigo]);
            }
        }

        // Verificar que la columna existe en representantes
        if (!\Illuminate\Support\Facades\Schema::hasColumn('representantes', 'codigo_interno')) {
            return;
        }

        // Generar códigos para Representantes existentes que no tienen código
        $representantes = DB::table('representantes')
            ->whereNull('codigo_interno')
            ->orWhere('codigo_interno', '')
            ->orderBy('id')
            ->get();

        if ($representantes->isNotEmpty()) {
            $maxRep = DB::table('representantes')
                ->where('codigo_interno', 'like', 'REP-%')
                ->selectRaw("COALESCE(MAX(CAST(SUBSTRING(codigo_interno, 5) AS UNSIGNED)), 0) AS maximo")
                ->value('maximo');

            foreach ($representantes as $index => $representante) {
                $codigo = 'REP-' . str_pad((int) $maxRep + $index + 1, 6, '0', STR_PAD_LEFT);
                DB::table('representantes')->where('id', $representante->id)->update(['codigo_interno' => $codigo]);
            }
        }
    }

    public function down(): void
    {
        // No es necesario revertir los datos generados
    }
};
