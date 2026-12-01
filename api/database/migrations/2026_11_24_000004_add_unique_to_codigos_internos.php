<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Agrega los constraints UNIQUE después de que los códigos internos
     * hayan sido generados. Esto evita conflictos con valores vacíos.
     */
    public function up(): void
    {
        // Agregar unique a nna si no existe ya
        if (Schema::hasColumn('nna', 'codigo_interno')) {
            Schema::table('nna', function (Blueprint $table) {
                $table->unique('codigo_interno');
            });
        }

        // Agregar unique a representantes si no existe ya
        if (Schema::hasColumn('representantes', 'codigo_interno')) {
            Schema::table('representantes', function (Blueprint $table) {
                $table->unique('codigo_interno');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('representantes', 'codigo_interno')) {
            Schema::table('representantes', function (Blueprint $table) {
                $table->dropUnique(['codigo_interno']);
            });
        }

        if (Schema::hasColumn('nna', 'codigo_interno')) {
            Schema::table('nna', function (Blueprint $table) {
                $table->dropUnique(['codigo_interno']);
            });
        }
    }
};
