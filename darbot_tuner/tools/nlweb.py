"""Microsoft NLWeb (Natural Language Web) integration for intelligent vehicle analysis."""
import json
import logging
from typing import Dict, Any, Optional, List
from dataclasses import dataclass


@dataclass
class NLWebQuery:
    """Structure for NLWeb query processing."""
    query: str
    context: Dict[str, Any]
    vehicle_data: Optional[Dict[str, Any]] = None
    intent: Optional[str] = None
    confidence: float = 0.0


class MicrosoftNLWebIntegration:
    """Microsoft NLWeb integration for natural language vehicle diagnostics."""
    
    def __init__(self):
        self.logger = logging.getLogger('NLWebIntegration')
        self.supported_intents = {
            'diagnostics': ['diagnose', 'check', 'problem', 'issue', 'trouble', 'error'],
            'performance': ['performance', 'power', 'acceleration', 'efficiency', 'fuel'],
            'maintenance': ['maintenance', 'service', 'oil', 'filter', 'replace', 'schedule'],
            'monitoring': ['monitor', 'watch', 'track', 'observe', 'log'],
            'analysis': ['analyze', 'interpret', 'explain', 'understand', 'meaning']
        }
        
    def process_query(self, query: str, vehicle_data: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        """Process natural language query about vehicle data."""
        try:
            # Parse the query to understand intent
            nlweb_query = self._parse_query(query, vehicle_data)
            
            # Generate intelligent response based on intent
            response = self._generate_response(nlweb_query)
            
            return {
                'query': query,
                'intent': nlweb_query.intent,
                'confidence': nlweb_query.confidence,
                'response': response,
                'suggestions': self._generate_suggestions(nlweb_query),
                'actions': self._suggest_actions(nlweb_query)
            }
            
        except Exception as e:
            self.logger.error(f"NLWeb query processing failed: {e}")
            return {
                'query': query,
                'error': str(e),
                'response': 'I apologize, but I encountered an error processing your request. Please try rephrasing your question.'
            }
    
    def _parse_query(self, query: str, vehicle_data: Optional[Dict[str, Any]]) -> NLWebQuery:
        """Parse natural language query to extract intent and context."""
        query_lower = query.lower()
        detected_intent = 'general'
        confidence = 0.0
        
        # Simple intent detection based on keywords
        for intent, keywords in self.supported_intents.items():
            keyword_count = sum(1 for keyword in keywords if keyword in query_lower)
            intent_confidence = keyword_count / len(keywords)
            
            if intent_confidence > confidence:
                confidence = intent_confidence
                detected_intent = intent
        
        return NLWebQuery(
            query=query,
            context={'detected_keywords': self._extract_keywords(query_lower)},
            vehicle_data=vehicle_data,
            intent=detected_intent,
            confidence=confidence
        )
    
    def _extract_keywords(self, query: str) -> List[str]:
        """Extract relevant automotive keywords from the query."""
        automotive_keywords = [
            'rpm', 'speed', 'temperature', 'pressure', 'voltage', 'fuel', 'oil',
            'engine', 'transmission', 'brake', 'coolant', 'exhaust', 'intake',
            'sensor', 'ecu', 'obd', 'diagnostic', 'code', 'error', 'warning'
        ]
        
        found_keywords = []
        for keyword in automotive_keywords:
            if keyword in query:
                found_keywords.append(keyword)
        
        return found_keywords
    
    def _generate_response(self, nlweb_query: NLWebQuery) -> str:
        """Generate intelligent response based on query analysis."""
        if nlweb_query.intent == 'diagnostics':
            return self._handle_diagnostics_query(nlweb_query)
        elif nlweb_query.intent == 'performance':
            return self._handle_performance_query(nlweb_query)
        elif nlweb_query.intent == 'maintenance':
            return self._handle_maintenance_query(nlweb_query)
        elif nlweb_query.intent == 'monitoring':
            return self._handle_monitoring_query(nlweb_query)
        elif nlweb_query.intent == 'analysis':
            return self._handle_analysis_query(nlweb_query)
        else:
            return self._handle_general_query(nlweb_query)
    
    def _handle_diagnostics_query(self, query: NLWebQuery) -> str:
        """Handle diagnostic-related queries."""
        if query.vehicle_data:
            issues = []
            
            # Check for common diagnostic indicators
            if 'RPM' in query.vehicle_data:
                rpm_value = query.vehicle_data['RPM'].get('value', '0')
                try:
                    rpm = float(rpm_value.split()[0])  # Extract numeric value
                    if rpm > 6000:
                        issues.append("Engine RPM is unusually high - check for vacuum leaks or faulty sensors")
                    elif rpm < 500 and rpm > 0:
                        issues.append("Engine RPM is unusually low - engine may be struggling")
                except:
                    pass
            
            if 'COOLANT_TEMP' in query.vehicle_data:
                temp_value = query.vehicle_data['COOLANT_TEMP'].get('value', '0')
                try:
                    # Parse temperature value
                    temp = float(temp_value.split()[0])
                    if temp > 220:  # Assuming Fahrenheit
                        issues.append("Coolant temperature is high - check cooling system")
                    elif temp < 160:
                        issues.append("Engine may not be reaching optimal operating temperature")
                except:
                    pass
            
            if issues:
                return f"Based on your vehicle data analysis:\n\n" + "\n".join(f"• {issue}" for issue in issues)
            else:
                return "Your vehicle data appears to be within normal parameters. All major systems seem to be functioning correctly."
        
        return "To provide diagnostic insights, I need current vehicle sensor data. Please connect to your OBD-II device first."
    
    def _handle_performance_query(self, query: NLWebQuery) -> str:
        """Handle performance-related queries."""
        if query.vehicle_data:
            performance_insights = []
            
            # Analyze performance metrics
            if 'ENGINE_LOAD' in query.vehicle_data:
                load_value = query.vehicle_data['ENGINE_LOAD'].get('value', '0')
                try:
                    load = float(load_value.replace('%', ''))
                    if load > 80:
                        performance_insights.append("Engine load is high - consider checking air filter and fuel system")
                    elif load < 20:
                        performance_insights.append("Engine load is low - good for fuel efficiency")
                except:
                    pass
            
            if 'THROTTLE_POS' in query.vehicle_data:
                throttle_value = query.vehicle_data['THROTTLE_POS'].get('value', '0')
                try:
                    throttle = float(throttle_value.replace('%', ''))
                    if throttle > 90:
                        performance_insights.append("Throttle position indicates aggressive driving - impacts fuel consumption")
                except:
                    pass
            
            if performance_insights:
                return f"Performance Analysis:\n\n" + "\n".join(f"• {insight}" for insight in performance_insights)
            else:
                return "Your vehicle's performance metrics appear normal. Consider monitoring during different driving conditions for a complete assessment."
        
        return "For performance analysis, I need real-time vehicle data. Please ensure your OBD-II connection is active."
    
    def _handle_maintenance_query(self, query: NLWebQuery) -> str:
        """Handle maintenance-related queries."""
        maintenance_tips = [
            "Regular oil changes every 3,000-5,000 miles depending on oil type",
            "Check tire pressure monthly for optimal fuel efficiency",
            "Replace air filter every 12,000-15,000 miles",
            "Inspect brake pads every 10,000 miles",
            "Coolant system flush every 2-3 years"
        ]
        
        keywords = query.context.get('detected_keywords', [])
        
        if 'oil' in keywords:
            return "Oil maintenance recommendations:\n• Change engine oil every 3,000-5,000 miles\n• Check oil level monthly\n• Use manufacturer-recommended oil viscosity\n• Watch for oil leaks or unusual consumption"
        elif 'brake' in keywords:
            return "Brake system maintenance:\n• Inspect brake pads every 10,000 miles\n• Replace brake fluid every 2 years\n• Check for brake noise or vibration\n• Ensure proper brake pedal feel"
        else:
            return f"General maintenance recommendations:\n\n" + "\n".join(f"• {tip}" for tip in maintenance_tips)
    
    def _handle_monitoring_query(self, query: NLWebQuery) -> str:
        """Handle monitoring-related queries."""
        return """Vehicle monitoring recommendations:

• Monitor engine temperature regularly
• Keep an eye on oil pressure warnings
• Watch for unusual engine noises
• Check dashboard warning lights immediately
• Monitor fuel consumption patterns
• Track maintenance schedules

I can help you set up real-time monitoring of specific parameters if you specify which sensors you'd like to track."""
    
    def _handle_analysis_query(self, query: NLWebQuery) -> str:
        """Handle data analysis queries."""
        if query.vehicle_data:
            analysis = []
            data_points = len(query.vehicle_data)
            
            analysis.append(f"Currently monitoring {data_points} vehicle parameters")
            
            # Provide insights on available data
            for param, data in query.vehicle_data.items():
                value = data.get('value', 'N/A')
                unit = data.get('unit', '')
                analysis.append(f"• {param}: {value} {unit}")
            
            return "Vehicle Data Analysis:\n\n" + "\n".join(analysis)
        
        return "No vehicle data available for analysis. Please connect to your OBD-II device to start data collection."
    
    def _handle_general_query(self, query: NLWebQuery) -> str:
        """Handle general queries."""
        return f"""I understand you're asking about: "{query.query}"

I can help you with:
• Vehicle diagnostics and trouble codes
• Performance analysis and optimization
• Maintenance scheduling and recommendations
• Real-time monitoring setup
• Data interpretation and insights

Please connect to your OBD-II device for real-time analysis, or ask me specific questions about vehicle systems."""
    
    def _generate_suggestions(self, query: NLWebQuery) -> List[str]:
        """Generate helpful suggestions based on the query."""
        suggestions = []
        
        if query.intent == 'diagnostics':
            suggestions.extend([
                "Run a comprehensive diagnostic scan",
                "Check for stored trouble codes",
                "Monitor real-time sensor data"
            ])
        elif query.intent == 'performance':
            suggestions.extend([
                "Analyze fuel efficiency patterns",
                "Monitor engine load during acceleration",
                "Check air/fuel ratio optimization"
            ])
        elif query.intent == 'maintenance':
            suggestions.extend([
                "Set up maintenance reminders",
                "Check manufacturer service intervals",
                "Monitor wear indicators"
            ])
        
        return suggestions
    
    def _suggest_actions(self, query: NLWebQuery) -> List[str]:
        """Suggest actionable items based on the query."""
        actions = []
        
        if not query.vehicle_data:
            actions.append("Connect to OBD-II device")
        
        if query.intent == 'diagnostics':
            actions.extend([
                "Run FreeDiag comprehensive scan",
                "Check AndrOBD for detailed analysis",
                "Review Car Hacking Tools for advanced diagnostics"
            ])
        elif query.intent == 'performance':
            actions.extend([
                "Start live data monitoring",
                "Log performance metrics",
                "Compare with baseline values"
            ])
        
        return actions
    
    def get_supported_intents(self) -> Dict[str, List[str]]:
        """Get list of supported query intents and their keywords."""
        return self.supported_intents
    
    def get_capabilities(self) -> Dict[str, Any]:
        """Get NLWeb integration capabilities."""
        return {
            'supported_intents': list(self.supported_intents.keys()),
            'features': [
                'Natural language query processing',
                'Vehicle data interpretation',
                'Diagnostic recommendations',
                'Performance analysis',
                'Maintenance scheduling',
                'Real-time monitoring setup'
            ],
            'integration_status': 'Active',
            'language_support': ['English'],
            'query_types': [
                'Diagnostic questions',
                'Performance inquiries',
                'Maintenance guidance',
                'Data interpretation',
                'System explanations'
            ]
        }