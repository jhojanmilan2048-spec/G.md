package com.example.marionettassistant

import com.example.marionettassistant.domain.dispositivos.DispositivosEscaneo.Logica
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * M45-r10 — el parseo SSDP es puro: misma respuesta → misma fila,
 * un EQUIPO es una fila aunque responda a varios ST, nombres legibles
 * y LOCATION con IP real (antes: host NULL y nombres «1»).
 */
class DispositivosEscaneoLogicaTest {

    private fun respuesta(
        st: String,
        server: String = "Linux/3.10 UPnP/1.1 Roku/9.10",
        location: String = "http://192.168.1.42:49152/description.xml"
    ): Logica.RespuestaSsdp = Logica.parseRespuesta(
        "HTTP/1.1 200 OK\r\nCACHE-CONTROL: max-age=1800\r\n" +
            "ST: $st\r\nUSN: uuid:prueba\r\n" +
            "LOCATION: $location\r\nSERVER: $server\r\n\r\n"
    )!!

    @Test
    fun `parsea st server y LOCATION con ip y puerto reales`() {
        val r = respuesta("urn:schemas-upnp-org:device:MediaRenderer:1")
        assertEquals("urn:schemas-upnp-org:device:MediaRenderer:1", r.st)
        assertEquals("192.168.1.42", r.locationHost)
        assertEquals(49152, r.locationPuerto)
        assertEquals("http://192.168.1.42:49152/description.xml", r.locationUrl)
        assertEquals("Linux/3.10 UPnP/1.1 Roku/9.10", r.server)
    }

    @Test
    fun `nombre legible del device urn, del rootdevice y por server`() {
        assertEquals(
            "MediaRenderer",
            Logica.nombreDe(respuesta("urn:schemas-upnp-org:device:MediaRenderer:1"))
        )
        assertEquals("rootdevice", Logica.nombreDe(respuesta("upnp:rootdevice")))
        assertEquals("algo-raro", Logica.nombreDe(respuesta("uuid:algo-raro")))
        // ST sin cola con letras → el SERVER dice la marca.
        assertEquals(
            "Linux/3.10 UPnP/1.1 Roku/9.10",
            Logica.nombreDe(respuesta("urn:x:1"))
        )
    }

    @Test
    fun `un equipo es UNA fila aunque responda a varios st`() {
        val a = Logica.claveSsdp(respuesta("urn:schemas-upnp-org:service:AVTransport:1"))
        val b = Logica.claveSsdp(respuesta("urn:schemas-upnp-org:service:RenderingControl:1"))
        val c = Logica.claveSsdp(respuesta("urn:schemas-upnp-org:device:MediaRenderer:1"))
        assertEquals(a, b)
        assertEquals(a, c)
    }

    @Test
    fun `sin LOCATION no hay host y la clave cae al st`() {
        val r = respuesta("upnp:rootdevice", location = "")
        assertEquals("", r.locationHost)
        assertEquals(0, r.locationPuerto)
        assertFalse(Logica.claveSsdp(r).contains("null"))
        assertFalse(Logica.claveSsdp(r) == Logica.claveSsdp(respuesta("upnp:rootdevice")))
    }

    @Test
    fun `el eco ssdp:all y las respuestas sin st se descartan`() {
        assertNull(
            Logica.parseRespuesta(
                "ST: ssdp:all\r\nLOCATION: http://1.2.3.4:80/x\r\nSERVER: x\r\n\r\n"
            )
        )
        assertNull(Logica.parseRespuesta("HTTP/1.1 200 OK\r\nSERVER: x\r\n\r\n"))
    }

    @Test
    fun `LOCATION sin puerto cae al 80 y LOCATION rota no revienta`() {
        val sinPuerto = respuesta("upnp:rootdevice", location = "http://10.0.0.9/desc.xml")
        assertEquals(80, sinPuerto.locationPuerto)
        assertEquals("10.0.0.9", sinPuerto.locationHost)
        val rota = Logica.parseRespuesta(
            "ST: upnp:rootdevice\r\nLOCATION: no es una url\r\n\r\n"
        )
        assertTrue(rota != null && rota.locationHost.isBlank())
    }

    @Test
    fun `cabeceras en cualquier orden y casing se parsean`() {
        val r = Logica.parseRespuesta(
            "HTTP/1.1 200 OK\r\nlocation: http://10.1.1.7:5000/desc\r\n" +
                "st: Urn:schemas-upnp-org:device:InternetGatewayDevice:1\r\n\r\n"
        )!!
        assertEquals("10.1.1.7", r.locationHost)
        assertEquals(5000, r.locationPuerto)
        assertEquals("InternetGatewayDevice", Logica.nombreDe(r))
    }

    @Test
    fun `ipsDeSubred cubre 1 a 254 en little-endian`() {
        // 192.168.1.10 tal como llega en dhcpInfo.ipAddress (int little-endian).
        val ip = 10 or (1 shl 8) or (168 shl 16) or (192 shl 24)
        val ips = Logica.ipsDeSubred(ip)
        assertEquals(254, ips.size)
        assertEquals("192.168.1.1", ips.first())
        assertEquals("192.168.1.254", ips.last())
        assertFalse(ips.contains("192.168.1.0"))
        assertFalse(ips.contains("192.168.1.255"))
        assertTrue(ips.contains("192.168.1.42"))
    }

    @Test
    fun `los puertos del sondeo son solo los que la app usa`() {
        val puertos = Logica.puertosSondeados()
        assertEquals(6, puertos.size)
        assertEquals(8123, puertos.first { it.second == "ha" }.first)
        assertTrue(puertos.filter { it.second == "mqtt" }.map { it.first }
            .containsAll(listOf(1883, 1884)))
        // Lo no compatible SIEMPRE lleva etiqueta humana (nunca fila sin nombre).
        assertTrue(puertos.filter { it.second.isEmpty() }.all { it.third.isNotBlank() })
        assertTrue(puertos.none { it.second == "ha" && it.first != 8123 })
    }
}
