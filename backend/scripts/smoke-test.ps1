param(
  [string]$BaseUrl = "http://127.0.0.1:3000",
  [string]$ApiKey = "nocode-api-key-2026",
  [switch]$StartServer
)

$headers = @{
  "x-api-key" = $ApiKey
  "Content-Type" = "application/json"
}

function Invoke-Api {
  param(
    [string]$Method,
    [string]$Url,
    [object]$Body = $null
  )

  if ($null -ne $Body) {
    $jsonBody = $Body | ConvertTo-Json -Depth 20
    return Invoke-RestMethod -Method $Method -Uri $Url -Headers $headers -Body $jsonBody
  }

  return Invoke-RestMethod -Method $Method -Uri $Url -Headers $headers
}

function Wait-ForHealth {
  param(
    [string]$Url,
    [int]$MaxAttempts = 30
  )

  for ($i = 0; $i -lt $MaxAttempts; $i++) {
    try {
      Invoke-RestMethod -Method GET -Uri "$Url/health" | Out-Null
      return $true
    } catch {
      Start-Sleep -Milliseconds 500
    }
  }

  return $false
}

$serverProcess = $null
try {
  if ($StartServer) {
    Write-Host "0) Start local server..."
    $serverProcess = Start-Process -FilePath "npm" -ArgumentList "run", "dev" -PassThru -WindowStyle Hidden
  }

  Write-Host "1) Health check..."
  if (-not (Wait-ForHealth -Url $BaseUrl)) {
    if ($StartServer) {
      throw "API baslatildi ama health hazir olmadi: $BaseUrl"
    }
    throw "API erisilemiyor: $BaseUrl. Once backend'i calistir (npm run dev) ya da -StartServer kullan."
  }

  Write-Host "2) Create project..."
  $project = Invoke-Api -Method POST -Url "$BaseUrl/api/projects" -Body @{
    name = "Smoke Project $(Get-Date -Format 'yyyyMMdd-HHmmss')"
  }
  $projectId = $project.data.id

  Write-Host "3) Create table..."
  $usersTable = Invoke-Api -Method POST -Url "$BaseUrl/api/projects/$projectId/tables" -Body @{
    name = "users"
  }
  $usersTableId = $usersTable.data.id

  $companiesTable = Invoke-Api -Method POST -Url "$BaseUrl/api/projects/$projectId/tables" -Body @{
    name = "companies"
  }
  $companiesTableId = $companiesTable.data.id

  Write-Host "4) Create columns..."
  $usersIdColumn = Invoke-Api -Method POST -Url "$BaseUrl/api/projects/$projectId/tables/$usersTableId/columns" -Body @{
    name = "id"
    type = "uuid"
    nullable = $false
    isPrimary = $true
  }

  $usersEmailColumn = Invoke-Api -Method POST -Url "$BaseUrl/api/projects/$projectId/tables/$usersTableId/columns" -Body @{
    name = "email"
    type = "string"
    nullable = $false
    isUnique = $true
  }

  $usersActiveColumn = Invoke-Api -Method POST -Url "$BaseUrl/api/projects/$projectId/tables/$usersTableId/columns" -Body @{
    name = "is_active"
    type = "bool"
    nullable = $false
  }

  $usersCompanyIdColumn = Invoke-Api -Method POST -Url "$BaseUrl/api/projects/$projectId/tables/$usersTableId/columns" -Body @{
    name = "company_id"
    type = "uuid"
    nullable = $false
  }

  $companiesIdColumn = Invoke-Api -Method POST -Url "$BaseUrl/api/projects/$projectId/tables/$companiesTableId/columns" -Body @{
    name = "id"
    type = "uuid"
    nullable = $false
    isPrimary = $true
  }

  $companiesNameColumn = Invoke-Api -Method POST -Url "$BaseUrl/api/projects/$projectId/tables/$companiesTableId/columns" -Body @{
    name = "name"
    type = "string"
    nullable = $false
  }

  Write-Host "5) Create relation..."
  $relation = Invoke-Api -Method POST -Url "$BaseUrl/api/projects/$projectId/tables/relations/all" -Body @{
    sourceTableId = $usersTableId
    sourceColumnId = $usersCompanyIdColumn.data.id
    targetTableId = $companiesTableId
    targetColumnId = $companiesIdColumn.data.id
    onDeleteAction = "CASCADE"
    onUpdateAction = "NO ACTION"
  }

  Write-Host "6) Insert rows..."
  Invoke-Api -Method POST -Url "$BaseUrl/api/projects/$projectId/tables/$companiesTableId/rows" -Body @{
    data = @{
      id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
      name = "Acme Inc"
    }
  } | Out-Null

  Invoke-Api -Method POST -Url "$BaseUrl/api/projects/$projectId/tables/$usersTableId/rows" -Body @{
    data = @{
      id = "11111111-1111-1111-1111-111111111111"
      email = "test1@example.com"
      is_active = $true
      company_id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
    }
  } | Out-Null

  Invoke-Api -Method POST -Url "$BaseUrl/api/projects/$projectId/tables/$usersTableId/rows" -Body @{
    data = @{
      id = "22222222-2222-2222-2222-222222222222"
      email = "test2@example.com"
      is_active = $false
      company_id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
    }
  } | Out-Null

  Write-Host "7) Export SQL..."
  $sqlExport = Invoke-Api -Method GET -Url "$BaseUrl/api/projects/$projectId/export/sql?dialect=postgres&withData=true&dropIfExists=true"
  $sql = $sqlExport.data.sql

  if (-not ($sql -match "FOREIGN KEY")) {
    throw "Smoke test failed: export SQL icinde FOREIGN KEY bulunamadi."
  }

  if (-not ($sql -match "ON DELETE CASCADE")) {
    throw "Smoke test failed: export SQL icinde ON DELETE CASCADE bulunamadi."
  }

  $outputDir = Join-Path (Get-Location) "tmp"
  if (-not (Test-Path $outputDir)) {
    New-Item -ItemType Directory -Path $outputDir | Out-Null
  }
  $outputFile = Join-Path $outputDir "smoke-export-$projectId.sql"
  $sql | Out-File -FilePath $outputFile -Encoding utf8

  Write-Host "8) Meta checks..."
  $types = Invoke-Api -Method GET -Url "$BaseUrl/api/meta/types?dialect=postgres"
  $relationActions = Invoke-Api -Method GET -Url "$BaseUrl/api/meta/relation-actions"

  Write-Host ""
  Write-Host "Smoke test tamamlandi."
  Write-Host "Project ID : $projectId"
  Write-Host "Users Table ID     : $usersTableId"
  Write-Host "Companies Table ID : $companiesTableId"
  Write-Host "Relation ID        : $($relation.data.id)"
  Write-Host "SQL Output : $outputFile"
  Write-Host "Type Count : $($types.data.Count)"
  Write-Host "Relation Actions Count : $($relationActions.data.Count)"
}
finally {
  if ($null -ne $serverProcess -and -not $serverProcess.HasExited) {
    Write-Host "9) Stop local server..."
    Stop-Process -Id $serverProcess.Id -Force
  }
}
