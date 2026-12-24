package br.com.lembra;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Modules (one per package): auth (login), reminders, people, companies, schedule, imports and samples.
 * "schedule" reads from "people" and "companies", never the other way around.
 */
@SpringBootApplication
public class LembraApplication {
    public static void main(String[] args) {
        SpringApplication.run(LembraApplication.class, args);
    }
}
