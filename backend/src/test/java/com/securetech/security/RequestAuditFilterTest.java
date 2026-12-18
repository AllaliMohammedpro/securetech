package com.securetech.security;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

class RequestAuditFilterTest {
    @Test
    void auditRecordsStatusWithoutQueryOrBody() throws Exception {
        Logger logger = (Logger) LoggerFactory.getLogger("securetech.audit");
        ch.qos.logback.classic.Level previousLevel = logger.getLevel();
        logger.setLevel(ch.qos.logback.classic.Level.INFO);
        ListAppender<ILoggingEvent> events = new ListAppender<>();
        events.start();
        logger.addAppender(events);
        try {
            MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/auth/login");
            request.setQueryString("token=excluded-query");
            request.setContent("excluded-body".getBytes(java.nio.charset.StandardCharsets.UTF_8));
            MockHttpServletResponse response = new MockHttpServletResponse();
            new RequestAuditFilter().doFilter(request, response, (req, res) -> response.setStatus(401));
            String fields = events.list.get(0).getKeyValuePairs().toString();
            assertEquals(401, response.getStatus());
            assertFalse(fields.contains("excluded-query"));
            assertFalse(fields.contains("excluded-body"));
            org.junit.jupiter.api.Assertions.assertTrue(fields.contains("401"));
            org.junit.jupiter.api.Assertions.assertTrue(fields.contains("ANONYMOUS"));
        } finally {
            logger.detachAppender(events);
            logger.setLevel(previousLevel);
            events.stop();
        }
    }
}
