package com.example.intellinflate.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.intellinflate.models.*
import com.example.intellinflate.viewmodel.ConnectionStatus
import com.example.intellinflate.viewmodel.PsiPilotUIState

/**
 * Main PSI PILOT Dashboard
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PsiPilotDashboard(
    uiState: PsiPilotUIState,
    onStartSession: () -> Unit,
    onDetectVehicle: () -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp)
    ) {
        // Header
        Text(
            text = "PSI PILOT",
            style = MaterialTheme.typography.headlineLarge,
            fontWeight = FontWeight.Bold
        )
        
        Text(
            text = "AI-Powered Tire Service Station",
            style = MaterialTheme.typography.bodyLarge,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        
        Spacer(modifier = Modifier.height(24.dp))
        
        // Connection Status Card
        ConnectionStatusCard(
            connectionState = uiState.connectionState,
            stationInfo = uiState.stationInfo
        )
        
        Spacer(modifier = Modifier.height(16.dp))
        
        // Session Status
        SessionStatusCard(
            sessionStatus = uiState.sessionStatus,
            sessionId = uiState.currentSessionId,
            currentVehicle = uiState.currentVehicle,
            onStartSession = onStartSession,
            onDetectVehicle = onDetectVehicle
        )
        
        Spacer(modifier = Modifier.height(16.dp))
        
        // Live Inflation Data (if inflating)
        uiState.liveInflationData?.let { liveData ->
            LiveInflationCard(liveData)
            Spacer(modifier = Modifier.height(16.dp))
        }
        
        // Quick Stats
        if (uiState.currentVehicle != null) {
            QuickStatsGrid(uiState)
        }
    }
}

@Composable
private fun ConnectionStatusCard(
    connectionState: ConnectionStatus,
    stationInfo: PsiPilotStation?
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(
            containerColor = when (connectionState) {
                ConnectionStatus.CONNECTED -> Color(0xFF10B981).copy(alpha = 0.1f)
                ConnectionStatus.CONNECTING -> Color(0xFF3B82F6).copy(alpha = 0.1f)
                ConnectionStatus.ERROR -> Color(0xFFEF4444).copy(alpha = 0.1f)
                else -> MaterialTheme.colorScheme.surfaceVariant
            }
        )
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    imageVector = when (connectionState) {
                        ConnectionStatus.CONNECTED -> Icons.Default.Wifi
                        ConnectionStatus.CONNECTING -> Icons.Default.WifiFind
                        ConnectionStatus.ERROR -> Icons.Default.WifiOff
                        else -> Icons.Default.WifiOff
                    },
                    contentDescription = null,
                    tint = when (connectionState) {
                        ConnectionStatus.CONNECTED -> Color(0xFF10B981)
                        ConnectionStatus.CONNECTING -> Color(0xFF3B82F6)
                        ConnectionStatus.ERROR -> Color(0xFFEF4444)
                        else -> MaterialTheme.colorScheme.onSurfaceVariant
                    }
                )
                
                Spacer(Modifier.width(12.dp))
                
                Column {
                    Text(
                        text = when (connectionState) {
                            ConnectionStatus.CONNECTED -> "Connected"
                            ConnectionStatus.CONNECTING -> "Connecting..."
                            ConnectionStatus.ERROR -> "Connection Error"
                            else -> "Not Connected"
                        },
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    
                    stationInfo?.let {
                        Text(
                            text = "${it.name} - ${it.location}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
            
            if (connectionState == ConnectionStatus.CONNECTED) {
                Icon(
                    imageVector = Icons.Default.CheckCircle,
                    contentDescription = null,
                    tint = Color(0xFF10B981)
                )
            }
        }
    }
}

@Composable
private fun SessionStatusCard(
    sessionStatus: InflationStatus,
    sessionId: String?,
    currentVehicle: VehicleProfile?,
    onStartSession: () -> Unit,
    onDetectVehicle: () -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(16.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Session Status",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
                
                StatusChip(sessionStatus)
            }
            
            Spacer(Modifier.height(12.dp))
            
            if (sessionId != null) {
                Text(
                    text = "Session ID: ${sessionId.take(8)}...",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(Modifier.height(8.dp))
            }
            
            currentVehicle?.let { vehicle ->
                Divider()
                Spacer(Modifier.height(12.dp))
                
                Row(
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Default.DirectionsCar,
                        contentDescription = null,
                        modifier = Modifier.size(40.dp),
                        tint = MaterialTheme.colorScheme.primary
                    )
                    Spacer(Modifier.width(12.dp))
                    Column {
                        Text(
                            text = vehicle.vehicleType.displayName,
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = vehicle.licensePlate,
                            style = MaterialTheme.typography.bodyMedium,
                            letterSpacing = 1.sp
                        )
                    }
                }
                
                Spacer(Modifier.height(12.dp))
            }
            
            // Action Buttons
            when (sessionStatus) {
                InflationStatus.WAITING_FOR_CONNECTION -> {
                    Text(
                        text = "Connect to a PSI PILOT station to begin",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                InflationStatus.DETECTING_VEHICLE -> {
                    CircularProgressIndicator(
                        modifier = Modifier
                            .size(24.dp)
                            .align(Alignment.CenterHorizontally)
                    )
                }
                InflationStatus.READY_TO_START -> {
                    Button(
                        onClick = onStartSession,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Start Service")
                    }
                }
                else -> {
                    // Show current status
                }
            }
        }
    }
}

@Composable
private fun StatusChip(status: InflationStatus) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = when (status) {
            InflationStatus.COMPLETED -> Color(0xFF10B981)
            InflationStatus.INFLATING, InflationStatus.ANALYZING_TIRE_HEALTH -> Color(0xFF3B82F6)
            InflationStatus.ERROR -> Color(0xFFEF4444)
            else -> MaterialTheme.colorScheme.secondaryContainer
        }.copy(alpha = 0.2f)
    ) {
        Text(
            text = status.name.replace("_", " "),
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.Bold,
            color = when (status) {
                InflationStatus.COMPLETED -> Color(0xFF10B981)
                InflationStatus.INFLATING, InflationStatus.ANALYZING_TIRE_HEALTH -> Color(0xFF3B82F6)
                InflationStatus.ERROR -> Color(0xFFEF4444)
                else -> MaterialTheme.colorScheme.onSecondaryContainer
            }
        )
    }
}

@Composable
private fun LiveInflationCard(liveData: ESP32LiveData) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.primaryContainer
        )
    ) {
        Column(
            modifier = Modifier.padding(16.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    imageVector = Icons.Default.Air,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = "Live Inflation",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
            }
            
            Spacer(Modifier.height(16.dp))
            
            // Progress Bar
            LinearProgressIndicator(
                progress = liveData.progress,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(8.dp),
                color = MaterialTheme.colorScheme.primary
            )
            
            Spacer(Modifier.height(12.dp))
            
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceAround
            ) {
                InflationStat("Current", "${liveData.currentPSI} PSI")
                InflationStat("Target", "${liveData.targetPSI} PSI")
                liveData.estimatedTimeRemaining?.let {
                    InflationStat("ETA", "${it}s")
                }
            }
        }
    }
}

@Composable
private fun InflationStat(label: String, value: String) {
    Column(
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Text(
            text = value,
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold
        )
    }
}

@Composable
private fun QuickStatsGrid(uiState: PsiPilotUIState) {
    Column {
        Text(
            text = "Quick Stats",
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold
        )
        
        Spacer(Modifier.height(12.dp))
        
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            StatCard(
                icon = Icons.Default.Scanner,
                label = "Scans",
                value = "${uiState.tireScanResults.size}/4",
                modifier = Modifier.weight(1f)
            )
            
            StatCard(
                icon = Icons.Default.BubbleChart,
                label = "Leaks",
                value = "${uiState.leakTestResults.count { it.value.hasLeak }}",
                modifier = Modifier.weight(1f)
            )
        }
        
        Spacer(Modifier.height(8.dp))
        
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            StatCard(
                icon = Icons.Default.History,
                label = "Services",
                value = "${uiState.serviceHistory?.services?.size ?: 0}",
                modifier = Modifier.weight(1f)
            )
            
            StatCard(
                icon = Icons.Default.CheckCircle,
                label = "Status",
                value = uiState.sessionStatus.name.take(6),
                modifier = Modifier.weight(1f)
            )
        }
    }
}

@Composable
private fun StatCard(
    icon: ImageVector,
    label: String,
    value: String,
    modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary
            )
            Spacer(Modifier.height(8.dp))
            Text(
                text = value,
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}
