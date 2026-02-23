package com.example.intellinflate.models

import java.util.Date

/**
 * Vehicle Profile - Detected and classified vehicle information
 */
data class VehicleProfile(
    val vehicleId: String,
    val licensePlate: String,
    val vehicleType: VehicleType,
    val make: String? = null,
    val model: String? = null,
    val year: Int? = null,
    val recommendedPSI: TiresPSI,
    val imageUrl: String? = null,
    val detectedAt: Long = System.currentTimeMillis()
)

enum class VehicleType(val displayName: String, val defaultPSI: Float) {
    MOTORCYCLE("Motorcycle", 28f),
    HATCHBACK("Hatchback", 32f),
    SEDAN("Sedan", 33f),
    SUV("SUV", 35f),
    PICKUP_TRUCK("Pickup Truck", 35f),
    VAN("Van", 36f),
    TRUCK("Truck", 80f),
    BUS("Bus", 105f),
    UNKNOWN("Unknown", 32f)
}

/**
 * Tire PSI configuration for all wheels
 */
data class TiresPSI(
    val frontLeft: Float,
    val frontRight: Float,
    val rearLeft: Float,
    val rearRight: Float,
    val unit: PressureUnit = PressureUnit.PSI
) {
    fun toList() = listOf(frontLeft, frontRight, rearLeft, rearRight)
    fun average() = toList().average().toFloat()
}

enum class PressureUnit(val symbol: String) {
    PSI("PSI"),
    BAR("bar"),
    KPA("kPa")
}

/**
 * Inflation Session - Real-time inflation tracking
 */
data class InflationSession(
    val sessionId: String,
    val vehicle: VehicleProfile,
    val startTime: Long,
    val endTime: Long? = null,
    val targetPSI: TiresPSI,
    val initialPSI: TiresPSI? = null,
    val currentPSI: TiresPSI? = null,
    val status: InflationStatus,
    val currentTire: TirePosition? = null,
    val pressureGraph: List<PressureReading> = emptyList()
)

enum class InflationStatus {
    WAITING_FOR_CONNECTION,
    DETECTING_VEHICLE,
    READY_TO_START,
    INFLATING,
    TESTING_FOR_LEAKS,
    ANALYZING_TIRE_HEALTH,
    COMPLETED,
    STOPPED,
    ERROR
}

enum class TirePosition(val displayName: String) {
    FRONT_LEFT("Front Left"),
    FRONT_RIGHT("Front Right"),
    REAR_LEFT("Rear Left"),
    REAR_RIGHT("Rear Right")
}

/**
 * Pressure Reading - Time-series data for monitoring
 */
data class PressureReading(
    val timestamp: Long,
    val pressure: Float,
    val temperature: Float? = null,
    val tirePosition: TirePosition
)

/**
 * Tire Health Report - Comprehensive tire diagnostics
 */
data class TireHealthReport(
    val reportId: String,
    val vehicle: VehicleProfile,
    val timestamp: Long = System.currentTimeMillis(),
    val tireConditions: Map<TirePosition, TireCondition>,
    val leakDetection: LeakDetectionResult,
    val overallHealth: TireHealthStatus,
    val recommendations: List<String>,
    val warnings: List<TireWarning>
)

data class TireCondition(
    val position: TirePosition,
    val currentPSI: Float,
    val targetPSI: Float,
    val temperature: Float?,
    val treadDepth: TreadDepthStatus,
    val wearPattern: WearPattern,
    val hasLeak: Boolean,
    val leakRate: Float? = null, // PSI per minute
    val condition: TireHealthStatus,
    val notes: String? = null
)

enum class TireHealthStatus(val color: Long, val displayName: String) {
    EXCELLENT(0xFF10B981, "Excellent"),
    GOOD(0xFF3B82F6, "Good"),
    FAIR(0xFFF59E0B, "Fair"),
    POOR(0xFFEF4444, "Poor"),
    CRITICAL(0xFF991B1B, "Critical")
}

enum class TreadDepthStatus {
    EXCELLENT,  // > 7mm
    GOOD,       // 5-7mm
    FAIR,       // 3-5mm
    WORN,       // 1.6-3mm (consider replacement)
    ILLEGAL     // < 1.6mm (must replace)
}

enum class WearPattern {
    NORMAL,
    CENTER_WEAR,        // Over-inflation
    EDGE_WEAR,          // Under-inflation
    ONE_SIDE_WEAR,      // Alignment issues
    CUPPING_SCALLOPING, // Suspension issues
    FEATHERING          // Alignment issues
}

/**
 * Leak Detection Result
 */
data class LeakDetectionResult(
    val hasLeaks: Boolean,
    val leaksDetected: List<LeakInfo>,
    val testDuration: Long, // milliseconds
    val confidenceLevel: Float // 0.0 to 1.0
)

data class LeakInfo(
    val tirePosition: TirePosition,
    val leakType: LeakType,
    val leakRate: Float, // PSI per minute
    val severity: LeakSeverity,
    val detectedAt: Long
)

enum class LeakType {
    SLOW_LEAK,      // < 0.5 PSI/min
    MODERATE_LEAK,  // 0.5-2 PSI/min
    FAST_LEAK,      // > 2 PSI/min
    PUNCTURE        // Detected puncture
}

enum class LeakSeverity {
    MINOR,
    MODERATE,
    SEVERE,
    CRITICAL
}

/**
 * Tire Warning
 */
data class TireWarning(
    val type: WarningType,
    val message: String,
    val severity: WarningSeverity,
    val affectedTires: List<TirePosition>
)

enum class WarningType {
    LOW_PRESSURE,
    HIGH_PRESSURE,
    PRESSURE_IMBALANCE,
    LEAK_DETECTED,
    WORN_TREAD,
    IRREGULAR_WEAR,
    HIGH_TEMPERATURE,
    CALIBRATION_NEEDED
}

enum class WarningSeverity {
    INFO,
    WARNING,
    CRITICAL
}

/**
 * Service History - Historical records of tire services
 */
data class ServiceHistory(
    val historyId: String,
    val vehicle: VehicleProfile,
    val services: List<ServiceRecord>
)

data class ServiceRecord(
    val recordId: String,
    val timestamp: Long,
    val serviceType: ServiceType,
    val report: TireHealthReport?,
    val notes: String? = null,
    val stationId: String? = null,
    val technician: String? = null
)

enum class ServiceType {
    INFLATION,
    LEAK_CHECK,
    TIRE_INSPECTION,
    PRESSURE_ADJUSTMENT,
    FULL_DIAGNOSTIC
}

/**
 * PSI Pilot Station Information
 */
data class PsiPilotStation(
    val stationId: String,
    val name: String,
    val location: String,
    val ipAddress: String,
    val port: Int = 80,
    val status: StationStatus,
    val capabilities: List<StationCapability>,
    val lastSeen: Long = System.currentTimeMillis()
)

enum class StationStatus {
    ONLINE,
    OFFLINE,
    BUSY,
    MAINTENANCE,
    ERROR
}

enum class StationCapability {
    AUTO_INFLATE,
    LEAK_DETECTION,
    TIRE_HEALTH_SCAN,
    VEHICLE_DETECTION,
    NUMBER_PLATE_RECOGNITION,
    TEMPERATURE_MONITORING
}

/**
 * Real-time ESP32 Data
 */
data class ESP32LiveData(
    val timestamp: Long = System.currentTimeMillis(),
    val currentPSI: Float,
    val targetPSI: Float,
    val temperature: Float?,
    val isInflating: Boolean,
    val valveOpen: Boolean,
    val compressorRunning: Boolean,
    val progress: Float, // 0.0 to 1.0
    val estimatedTimeRemaining: Int? = null // seconds
)
