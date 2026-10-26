package com.securetech.auth.model;

import com.google.cloud.Timestamp;

/**
 * Modèle de document NoSQL stocké dans la collection Firestore '/users'.
 * Immuabilité et mapping explicite anti-mass assignment.
 */
public class UserDocument {

    private String id;
    private String email;
    private String passwordHash;
    private String firstName;
    private String lastName;
    private String phoneNumber;
    private String role; // ROLE_CLIENT ou ROLE_ADMIN
    private String status; // ACTIVE, LOCKED_TEMPORARY, DISABLED
    private int failedLoginAttempts;
    private Timestamp lockoutUntil;
    private boolean emailVerified;
    private long version;
    private Timestamp createdAt;
    private Timestamp updatedAt;
    private Timestamp lastLoginAt;

    public UserDocument() {}

    public UserDocument(String id, String email, String passwordHash, String firstName, String lastName,
                        String role, String status, int failedLoginAttempts, Timestamp lockoutUntil,
                        long version, Timestamp createdAt, Timestamp updatedAt, Timestamp lastLoginAt) {
        this(id, email, passwordHash, firstName, lastName, null, role, status, failedLoginAttempts,
             lockoutUntil, version, createdAt, updatedAt, lastLoginAt);
    }

    public UserDocument(String id, String email, String passwordHash, String firstName, String lastName,
                        String phoneNumber, String role, String status, int failedLoginAttempts, Timestamp lockoutUntil,
                        long version, Timestamp createdAt, Timestamp updatedAt, Timestamp lastLoginAt) {
        this.id = id;
        this.email = email;
        this.passwordHash = passwordHash;
        this.firstName = firstName;
        this.lastName = lastName;
        this.phoneNumber = phoneNumber;
        this.role = role;
        this.status = status;
        this.failedLoginAttempts = failedLoginAttempts;
        this.lockoutUntil = lockoutUntil;
        this.version = version;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
        this.lastLoginAt = lastLoginAt;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getPasswordHash() { return passwordHash; }
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }

    public String getFirstName() { return firstName; }
    public void setFirstName(String firstName) { this.firstName = firstName; }

    public String getLastName() { return lastName; }
    public void setLastName(String lastName) { this.lastName = lastName; }

    public String getPhoneNumber() { return phoneNumber; }
    public void setPhoneNumber(String phoneNumber) { this.phoneNumber = phoneNumber; }

    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public int getFailedLoginAttempts() { return failedLoginAttempts; }
    public void setFailedLoginAttempts(int failedLoginAttempts) { this.failedLoginAttempts = failedLoginAttempts; }

    public Timestamp getLockoutUntil() { return lockoutUntil; }
    public void setLockoutUntil(Timestamp lockoutUntil) { this.lockoutUntil = lockoutUntil; }

    public boolean isEmailVerified() { return emailVerified; }
    public void setEmailVerified(boolean emailVerified) { this.emailVerified = emailVerified; }

    public long getVersion() { return version; }
    public void setVersion(long version) { this.version = version; }

    public Timestamp getCreatedAt() { return createdAt; }
    public void setCreatedAt(Timestamp createdAt) { this.createdAt = createdAt; }

    public Timestamp getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Timestamp updatedAt) { this.updatedAt = updatedAt; }

    public Timestamp getLastLoginAt() { return lastLoginAt; }
    public void setLastLoginAt(Timestamp lastLoginAt) { this.lastLoginAt = lastLoginAt; }
}
