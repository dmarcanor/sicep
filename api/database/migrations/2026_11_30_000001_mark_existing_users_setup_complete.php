<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Marca como completado el setup para usuarios existentes que ya tienen
     * PIN y preguntas de seguridad configuradas.
     */
    public function up(): void
    {
        DB::table('users')
            ->where('pin_configurado', true)
            ->where('preguntas_configuradas', true)
            ->update(['setup_completado' => true]);
    }

    public function down(): void
    {
        DB::table('users')
            ->where('setup_completado', true)
            ->update(['setup_completado' => false]);
    }
};
