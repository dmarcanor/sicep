<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Nna extends Model
{
    protected $table = 'nna';

    protected $fillable = [
        'codigo_interno',
        'documento_identidad',
        'nombres',
        'apellidos',
        'fecha_nacimiento',
        'sexo',
        'lugar_nacimiento',
        'observaciones',
    ];

    protected $casts = [
        // Sin formato, el cast 'date' serializa como ISO-8601 con hora y zona
        // (2012-03-14T00:00:00.000000Z). Es una fecha de nacimiento: no tiene
        // hora, y así <input type="date"> puede consumirla tal cual.
        'fecha_nacimiento' => 'date:Y-m-d',
    ];

    protected $appends = [
        'nombre_completo_nna',
    ];

    /**
     * Nombre completo para uso en labels del sistema.
     * Ejemplo: "JUAN PÉREZ"
     */
    public function getNombreCompletoNnaAttribute(): string
    {
        return trim("{$this->nombres} {$this->apellidos}");
    }

    public function expedientes(): HasMany
    {
        return $this->hasMany(Expediente::class, 'nna_id');
    }

    public function setNombresAttribute($value)
    {
        $this->attributes['nombres'] = strtoupper($value);
    }

    public function setApellidosAttribute($value)
    {
        $this->attributes['apellidos'] = strtoupper($value);
    }
}
