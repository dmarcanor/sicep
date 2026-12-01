<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Restaurar cedula como NOT NULL (fue accidentalmente hecha nullable)
        $driver = DB::getDriverName();
        if ($driver === 'mysql' || $driver === 'mariadb') {
            $column = DB::select("SHOW COLUMNS FROM representantes WHERE Field = 'cedula'");
            if (!empty($column) && $column[0]->Null === 'YES') {
                DB::statement('ALTER TABLE representantes MODIFY cedula VARCHAR(255) NOT NULL');
            }
        } elseif ($driver === 'pgsql') {
            DB::statement('ALTER TABLE representantes ALTER COLUMN cedula SET NOT NULL');
        }
    }

    public function down(): void
    {
        // No revertir - mantener cedula como NOT NULL
    }
};
