param(
    [ValidateRange(1, 65535)]
    [int]$Puerto = 3000,
    [Parameter(Mandatory = $true)]
    [string]$Interfaz,
    [Parameter(Mandatory = $true)]
    [string]$Programa,
    [string]$RutaResultado
)

$ErrorActionPreference = 'Stop'
try {
    $identidad = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = [Security.Principal.WindowsPrincipal]::new($identidad)
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Ejecuta este script como administrador para configurar el firewall de Windows.'
    }
    $programaResuelto = (Resolve-Path -LiteralPath $Programa).Path
    $adaptador = Get-NetAdapter -Name $Interfaz
    if ($adaptador.Status -ne 'Up') {
        throw 'La interfaz de red indicada no está conectada.'
    }
    $nombre = "Thanix-API-RedLocal-TCP-$Puerto"
    $regla = Get-NetFirewallRule -Name $nombre -ErrorAction SilentlyContinue
    $parametros = @{
        DisplayName = "Thanix API - Red local TCP $Puerto"
        Description = 'Acceso a Thanix desde la misma subred, por la interfaz seleccionada.'
        Enabled = 'True'
        Direction = 'Inbound'
        Action = 'Allow'
        Profile = @('Private', 'Public')
        InterfaceAlias = $Interfaz
        Protocol = 'TCP'
        LocalPort = $Puerto
        RemoteAddress = 'LocalSubnet'
        Program = $programaResuelto
        EdgeTraversalPolicy = 'Block'
    }
    if ($regla) {
        $actualizacion = @{} + $parametros
        $actualizacion.Remove('DisplayName')
        $actualizacion.NewDisplayName = $parametros.DisplayName
        Set-NetFirewallRule -Name $nombre @actualizacion | Out-Null
    } else {
        New-NetFirewallRule -Name $nombre @parametros | Out-Null
    }

    # Los bloqueos explícitos prevalecen sobre el permiso de Thanix. Conservamos
    # el bloqueo de Node en el resto de puertos TCP y excluimos sólo el solicitado.
    $puertosRestantes = @()
    if ($Puerto -gt 1) { $puertosRestantes += "1-$($Puerto - 1)" }
    if ($Puerto -lt 65535) { $puertosRestantes += "$($Puerto + 1)-65535" }
    $bloqueosAjustados = @()
    $respaldoBloqueos = @()
    $reglasBloqueo = @(Get-NetFirewallRule -PolicyStore PersistentStore -Enabled True -Direction Inbound -Action Block)
    foreach ($bloqueo in $reglasBloqueo) {
        $aplicacion = $bloqueo | Get-NetFirewallApplicationFilter
        $puertos = $bloqueo | Get-NetFirewallPortFilter
        if ($aplicacion.Program -eq $programaResuelto -and
            [string]$puertos.Protocol -eq 'TCP' -and
            @($puertos.LocalPort).Count -eq 1 -and
            $puertos.LocalPort -eq 'Any' -and
            ([string]$bloqueo.Profile -match 'Public|Private|Any')) {
            $respaldoBloqueos += @{
                nombre = $bloqueo.Name; programa = $aplicacion.Program
                perfil = [string]$bloqueo.Profile; puertosOriginales = @($puertos.LocalPort)
            }
        }
    }
    if ($respaldoBloqueos.Count) {
        $rutaRespaldo = Join-Path (Split-Path -Parent $PSScriptRoot) "tmp\firewall-node-antes-$Puerto-$(Get-Date -Format 'yyyyMMdd-HHmmss').json"
        $respaldoBloqueos | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $rutaRespaldo -Encoding UTF8
        foreach ($respaldo in $respaldoBloqueos) {
            Set-NetFirewallRule -PolicyStore PersistentStore -Name $respaldo.nombre -LocalPort $puertosRestantes | Out-Null
            $bloqueosAjustados += $respaldo.nombre
        }
    }

    $reglaEfectiva = Get-NetFirewallRule -PolicyStore ActiveStore -Name $nombre
    if ([string]$reglaEfectiva.Enabled -ne 'True' -or [string]$reglaEfectiva.Action -ne 'Allow') {
        throw 'La regla de Thanix no está habilitada en la política efectiva del firewall.'
    }
    $resultado = @{
        estado = 'configurado'; regla = $nombre; puerto = $Puerto
        interfaz = $Interfaz; origen = 'LocalSubnet'; bloqueosAjustados = $bloqueosAjustados
        permisoEfectivo = @{
            perfiles = [string]$reglaEfectiva.Profile
            aplicacion = ($reglaEfectiva | Get-NetFirewallApplicationFilter | Select-Object Program)
            puertos = ($reglaEfectiva | Get-NetFirewallPortFilter | Select-Object Protocol,LocalPort)
            direcciones = ($reglaEfectiva | Get-NetFirewallAddressFilter | Select-Object RemoteAddress)
            interfaz = ($reglaEfectiva | Get-NetFirewallInterfaceFilter | Select-Object InterfaceAlias)
        }
    }
    if ($RutaResultado) {
        $resultado | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $RutaResultado -Encoding UTF8
    }
    Write-Output "Firewall configurado: TCP $Puerto en $Interfaz, sólo desde la subred local."
} catch {
    if ($RutaResultado) {
        @{ estado = 'error'; mensaje = $_.Exception.Message; linea = $_.InvocationInfo.ScriptLineNumber } | ConvertTo-Json | Set-Content -LiteralPath $RutaResultado -Encoding UTF8
    }
    Write-Error $_.Exception.Message
    exit 1
}
