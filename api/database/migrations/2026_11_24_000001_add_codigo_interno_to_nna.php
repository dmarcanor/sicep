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
        if (!Schema::hasColumn('nna', 'codigo_interno')) {
            Schema::table('nna', function (Blueprint $table) {
                $table->string('codigo_interno')->nullable()->after('id');
            });
        }

        // Hacer documento_identidad nullable si no lo es ya
        $driver = DB::getDriverName();
        if ($driver === 'mysql' || $driver === 'mariadb') {
            $column = DB::select("SHOW COLUMNS FROM nna WHERE Field = 'documento_identidad'");
            if (!empty($column) && $column[0]->Null === 'NO') {
                DB::statement('ALTER TABLE nna MODIFY documento_identidad VARCHAR(255) NULL');
            }
        } elseif ($driver === 'pgsql') {
            DB::statement('ALTER TABLE nna ALTER COLUMN documento_identidad DROP NOT NULL');
        }
    }

    public function down(): void
    {
        $driver = DB::getDriverName();
        if ($driver === 'mysql' || $driver === 'mariadb') {
            $column = DB::select("SHOW COLUMNS FROM nna WHERE Field = 'documento_identidad'");
            if (!empty($column) && $column[0]->Null === 'YES') {
                DB::statement('ALTER TABLE nna MODIFY documento_identidad VARCHAR(255) NOT NULL');
            }
        } elseif ($driver === 'pgsql') {
            DB::statement('ALTER TABLE nna ALTER COLUMN documento_identidad SET NOT NULL');
        }

        if (Schema::hasColumn('nna', 'codigo_interno')) {
            Schema::table('nna', function (Blueprint $table) {
                $table->dropColumn('codigo_interno');
            });
        }
    }
};
