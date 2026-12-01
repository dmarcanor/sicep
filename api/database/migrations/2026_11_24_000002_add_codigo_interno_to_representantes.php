<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Solo agregar la columna si no existe (sin unique por ahora)
        if (!Schema::hasColumn('representantes', 'codigo_interno')) {
            Schema::table('representantes', function (Blueprint $table) {
                $table->string('codigo_interno')->nullable()->after('id');
            });
        }

        // La cédula debe permanecer como NOT NULL y unique
    }

    public function down(): void
    {
        if (Schema::hasColumn('representantes', 'codigo_interno')) {
            Schema::table('representantes', function (Blueprint $table) {
                $table->dropColumn('codigo_interno');
            });
        }
    }
};
