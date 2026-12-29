package br.com.lembra;

import static org.assertj.core.api.Assertions.assertThat;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** New migrations must work on a database that already has records. */
@Testcontainers
class MigrationTest {
    @Container
    static PostgreSQLContainer db = new PostgreSQLContainer("postgres:17-alpine");

    @Test
    void oldContactsStayAsTheyWereWithoutReturnOrConversations() throws Exception {
        var flyway = Flyway.configure().dataSource(db.getJdbcUrl(), db.getUsername(), db.getPassword());
        flyway.target("8").load().migrate();
        try (var connection = db.createConnection(""); var statement = connection.createStatement()) {
            statement.execute("insert into broker (name, email, password_hash) values ('A', 'antigo@teste.local', 'x')");
            statement.execute("insert into person (broker_id, name, phone, status, last_contact) select id, 'Ana', '21900000001', 'LEAD', '2025-01-10' from broker");
            statement.execute("insert into company (broker_id, trade_name, cnpj, status, last_contact) select id, 'E', '11222333000181', 'LEAD', '2025-01-10' from broker");

            flyway.target("latest").load().migrate();

            for (String table : new String[] {"person", "company"}) {
                try (var row = statement.executeQuery("select last_contact, return_date from " + table)) {
                    assertThat(row.next()).isTrue();
                    assertThat(row.getString("last_contact")).isEqualTo("2025-01-10");
                    assertThat(row.getString("return_date")).isNull();
                }
            }
            try (var row = statement.executeQuery("select count(*) from conversation")) {
                assertThat(row.next()).isTrue();
                assertThat(row.getInt(1)).isZero();
            }
        }
    }
}
