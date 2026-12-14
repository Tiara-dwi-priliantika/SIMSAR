<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ReportStatusLog extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['damage_report_id', 'changed_by', 'status_lama', 'status_baru', 'keterangan'];
}
