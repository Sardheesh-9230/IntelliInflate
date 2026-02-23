package com.example.intellinflate.viewmodel

import android.app.Application
import android.util.Log
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.intellinflate.models.*
import com.example.intellinflate.network.ESP32WiFiManager
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import java.util.*

/**
 * Main ViewModel for PSI PILOT Application
 */
class PsiPilotViewModel(application: Application) : AndroidViewModel(application) {
    
    private val TAG = "PsiPilotViewModel"
    private val wifiManager = ESP32WiFiManager()
    
    private val _uiState = MutableStateFlow(PsiPilotUIState())
    val uiState: StateFlow<PsiPilotUIState> = _uiState.asStateFlow()
    
    init {
        // Initialize with mock data for testing
        initializeMockData()
    }
    
    private fun initializeMockData() {
        _uiState.value = PsiPilotUIState(
            connectionState = ConnectionStatus.CONNECTED,
            stationInfo = PsiPilotStation(
                stationId = "PSI-PILOT-001",
                name = "Mock Test Station",
                location = "Development Testing",
                ipAddress = "192.168.1.100",
                status = StationStatus.ONLINE,
                capabilities = listOf(
                    StationCapability.VEHICLE_DETECTION,
                    StationCapability.TIRE_HEALTH_SCAN
                )
            ),
            sessionStatus = InflationStatus.READY_TO_START
        )
    }
    
    // ===== Connection Management =====
    
    fun connectToStation(ipAddress: String, port: Int = 80) {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null) }
            
            val config = ESP32WiFiManager.ConnectionConfig(
                ipAddress = ipAddress,
                port = port,
                enableAutoPolling = true
            )
            
            wifiManager.connect(config)
                .onSuccess { station ->
                    Log.d(TAG, "Connected to station: ${station.name}")
                    _uiState.update { it.copy(isLoading = false) }
                }
                .onFailure { error ->
                    Log.e(TAG, "Connection failed", error)
                    _uiState.update { it.copy(
                        isLoading = false,
                        error = "Connection failed: ${error.message}"
                    )}
                }
        }
    }
    
    fun disconnect() {
        wifiManager.disconnect()
        _uiState.value = PsiPilotUIState()
    }
    
    // ===== Session Management =====
    
    fun startNewSession() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true) }
            
            wifiManager.startSession()
                .onSuccess { sessionId ->
                    Log.d(TAG, "Session started: $sessionId")
                    _uiState.update { it.copy(
                        currentSessionId = sessionId,
                        sessionStatus = InflationStatus.DETECTING_VEHICLE,
                        isLoading = false
                    )}
                    
                    // Automatically request vehicle detection
                    detectVehicle()
                }
                .onFailure { error ->
                    _uiState.update { it.copy(
                        isLoading = false,
                        error = "Failed to start session: ${error.message}"
                    )}
                }
        }
    }
    
    // ===== Vehicle Detection =====
    
    fun detectVehicle() {
        viewModelScope.launch {
            _uiState.update { it.copy(
                isLoading = true,
                sessionStatus = InflationStatus.DETECTING_VEHICLE
            )}
            
            wifiManager.requestVehicleDetection()
                .onSuccess { result ->
                    Log.d(TAG, "Vehicle detected: ${result.vehicles.size} vehicle(s)")
                    
                    val detectedVehicle = result.vehicles.firstOrNull()
                    if (detectedVehicle != null) {
                        val vehicleProfile = VehicleProfile(
                            vehicleId = detectedVehicle.vehicleId,
                            licensePlate = detectedVehicle.licensePlate?.plateNumber ?: "UNKNOWN",
                            vehicleType = detectedVehicle.vehicleType.type,
                            recommendedPSI = TiresPSI(
                                frontLeft = detectedVehicle.vehicleType.type.defaultPSI,
                                frontRight = detectedVehicle.vehicleType.type.defaultPSI,
                                rearLeft = detectedVehicle.vehicleType.type.defaultPSI,
                                rearRight = detectedVehicle.vehicleType.type.defaultPSI
                            ),
                            imageUrl = result.imageUrl
                        )
                        
                        _uiState.update { it.copy(
                            vehicleDetectionResult = result,
                            currentVehicle = vehicleProfile,
                            sessionStatus = InflationStatus.READY_TO_START,
                            isLoading = false
                        )}
                        
                        // Load service history
                        loadServiceHistory(vehicleProfile.licensePlate)
                    }
                }
                .onFailure { error ->
                    _uiState.update { it.copy(
                        isLoading = false,
                        error = "Vehicle detection failed: ${error.message}"
                    )}
                }
        }
    }
    
    // ===== Tire Scanning =====
    
    fun scanTire(tirePosition: TirePosition) {
        viewModelScope.launch {
            _uiState.update { it.copy(
                isLoading = true,
                sessionStatus = InflationStatus.ANALYZING_TIRE_HEALTH,
                currentTireScanning = tirePosition
            )}
            
            wifiManager.requestTireScan(tirePosition)
                .onSuccess { scanResult ->
                    Log.d(TAG, "Tire scan complete for $tirePosition")
                    
                    val updatedScans = _uiState.value.tireScanResults.toMutableMap()
                    updatedScans[tirePosition] = scanResult
                    
                    _uiState.update { it.copy(
                        tireScanResults = updatedScans,
                        currentTireScanning = null,
                        isLoading = false
                    )}
                }
                .onFailure { error ->
                    _uiState.update { it.copy(
                        isLoading = false,
                        currentTireScanning = null,
                        error = "Tire scan failed: ${error.message}"
                    )}
                }
        }
    }
    
    fun scanAllTires() {
        viewModelScope.launch {
            val tires = listOf(
                TirePosition.FRONT_LEFT,
                TirePosition.FRONT_RIGHT,
                TirePosition.REAR_LEFT,
                TirePosition.REAR_RIGHT
            )
            
            for (tire in tires) {
                scanTire(tire)
                delay(2000) // Wait between scans
            }
        }
    }
    
    // ===== Inflation Control =====
    
    fun setTargetPSI(psi: TiresPSI) {
        viewModelScope.launch {
            wifiManager.setTargetPSI(psi)
                .onSuccess {
                    _uiState.update { state ->
                        state.copy(
                            targetPSI = psi,
                            currentVehicle = state.currentVehicle?.copy(
                                recommendedPSI = psi
                            )
                        )
                    }
                }
        }
    }
    
    fun startInflation(tirePosition: TirePosition) {
        viewModelScope.launch {
            _uiState.update { it.copy(
                sessionStatus = InflationStatus.INFLATING,
                currentTireInflating = tirePosition
            )}
            
            wifiManager.startInflation(tirePosition)
        }
    }
    
    fun stopInflation() {
        viewModelScope.launch {
            wifiManager.stopInflation()
            _uiState.update { it.copy(
                sessionStatus = InflationStatus.COMPLETED,
                currentTireInflating = null
            )}
        }
    }
    
    // ===== Leak Testing =====
    
    fun performLeakTest(tirePosition: TirePosition) {
        viewModelScope.launch {
            _uiState.update { it.copy(
                isLoading = true,
                sessionStatus = InflationStatus.TESTING_FOR_LEAKS
            )}
            
            wifiManager.requestLeakTest(tirePosition)
                .onSuccess { leakResult ->
                    val updatedLeaks = _uiState.value.leakTestResults.toMutableMap()
                    updatedLeaks[tirePosition] = leakResult
                    
                    _uiState.update { it.copy(
                        leakTestResults = updatedLeaks,
                        isLoading = false
                    )}
                }
                .onFailure { error ->
                    _uiState.update { it.copy(
                        isLoading = false,
                        error = "Leak test failed: ${error.message}"
                    )}
                }
        }
    }
    
    // ===== Service History =====
    
    private fun loadServiceHistory(licensePlate: String) {
        viewModelScope.launch {
            wifiManager.getServiceHistory(licensePlate)
                .onSuccess { history ->
                    _uiState.update { it.copy(serviceHistory = history) }
                }
                .onFailure { error ->
                    Log.w(TAG, "Could not load service history", error)
                }
        }
    }
    
    // ===== Handle ESP32 Responses =====
    
    private fun handleESP32Response(response: ESP32Response) {
        when (response.responseType) {
            ESP32ResponseType.INFLATION_UPDATE -> {
                response.inflationData?.let { data ->
                    _uiState.update { it.copy(liveInflationData = data) }
                }
            }
            ESP32ResponseType.ERROR -> {
                response.error?.let { error ->
                    _uiState.update { it.copy(error = error.errorMessage) }
                }
            }
            else -> {
                // Already handled in specific methods
            }
        }
    }
    
    // ===== UI Actions =====
    
    fun clearError() {
        _uiState.update { it.copy(error = null) }
    }
    
    fun selectNavigationTab(tab: NavigationTab) {
        _uiState.update { it.copy(selectedTab = tab) }
    }
    
    override fun onCleared() {
        super.onCleared()
        wifiManager.cleanup()
    }
}

/**
 * UI State for PSI PILOT Application
 */
data class PsiPilotUIState(
    val connectionState: ConnectionStatus = ConnectionStatus.DISCONNECTED,
    val stationInfo: PsiPilotStation? = null,
    val currentSessionId: String? = null,
    val sessionStatus: InflationStatus = InflationStatus.WAITING_FOR_CONNECTION,
    
    // Vehicle Detection
    val vehicleDetectionResult: VehicleDetectionResult? = null,
    val currentVehicle: VehicleProfile? = null,
    
    // Tire Scanning
    val tireScanResults: Map<TirePosition, TireScanResult> = emptyMap(),
    val currentTireScanning: TirePosition? = null,
    
    // Inflation
    val targetPSI: TiresPSI? = null,
    val liveInflationData: ESP32LiveData? = null,
    val currentTireInflating: TirePosition? = null,
    
    // Leak Testing
    val leakTestResults: Map<TirePosition, LeakTestResult> = emptyMap(),
    
    // Service History
    val serviceHistory: ServiceHistory? = null,
    
    // UI State
    val selectedTab: NavigationTab = NavigationTab.DASHBOARD,
    val isLoading: Boolean = false,
    val error: String? = null
)

enum class ConnectionStatus {
    DISCONNECTED,
    CONNECTING,
    CONNECTED,
    ERROR
}

enum class NavigationTab(val displayName: String) {
    DASHBOARD("Dashboard"),
    VEHICLE_DETECTION("Vehicle"),
    TIRE_SCAN("Tire Scan"),
    INFLATION("Inflation"),
    HISTORY("History")
}
