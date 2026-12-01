<?php

namespace App\Support;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/**
 * Genera códigos internos secuenciales para entidades que no son expedientes
 * (NNA, Representantes, etc.). Funciona igual que Correlativo pero sin
 * necesidad de que el modelo tenga todos los atributos del expediente.
 */
class CodigoInterno
{
    /**
     * Genera el siguiente código disponible para una tabla/columna dada.
     *
     * @param string $tabla   Nombre de la tabla (ej: 'nna', 'representantes')
     * @param string $prefijo Prefijo del código (ej: 'NNA-', 'REP-')
     * @return string Código generado (ej: 'NNA-000042')
     */
    public static function generar(string $tabla, string $prefijo): string
    {
        return DB::transaction(function () use ($tabla, $prefijo) {
            $inicio = strlen($prefijo) + 1;

            $ultimo = DB::table($tabla)
                ->where('codigo_interno', 'like', $prefijo . '%')
                ->lockForUpdate()
                ->selectRaw("COALESCE(MAX(CAST(SUBSTRING(codigo_interno, {$inicio}) AS UNSIGNED)), 0) AS maximo")
                ->value('maximo');

            return $prefijo . str_pad((int) $ultimo + 1, 6, '0', STR_PAD_LEFT);
        });
    }
}
